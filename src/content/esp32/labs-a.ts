// ESP32 projects 1-5 (guided laboratories). Firmware targets ESP-IDF v6.1.
// Complete programs are marked `idf-built`: tools/idf-check compiled them for the esp32 target (0 warnings).
// Fragments are marked `idf-checked`: spliced into their parent program and compiled, and every call checked
// against the v6.1 headers. Nothing here was run on a board.

/* ---------- small schematic-drawing helpers (inline SVG strings) ---------- */
import type { GlossaryTerm, Lab, RefItem, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const sch = {
  open: (w: number, h: number, label: string): string =>
    `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" font-family="system-ui, sans-serif" font-size="11">`,
  close: '</svg>',
  wire: (pts: string, attrs = ''): string => `<polyline points="${pts}" ${attrs}/>`,
  dot: (x: number, y: number): string => `<circle cx="${x}" cy="${y}" r="2.8" fill="currentColor"/>`,
  txt: (x: number, y: number, s: string, anchor = 'start', attrs = ''): string =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="currentColor" stroke="none" ${attrs}>${s}</text>`,
  // MCU or module outline with a title; pins are [y, label] on the right edge (side 'r') or left edge (side 'l')
  box(x: number, y: number, w: number, h: number, title: string, pins: [number, string][] = [], side = 'r'): string {
    let o =
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="var(--surface)"/>` +
      sch.txt(x + w / 2, y + 16, title, 'middle', 'font-weight="600"');
    for (const [py, label] of pins) {
      o +=
        side === 'r'
          ? sch.txt(x + w - 6, py + 4, label, 'end') + sch.wire(`${x + w},${py} ${x + w + 12},${py}`)
          : sch.txt(x + 6, py + 4, label) + sch.wire(`${x - 12},${py} ${x},${py}`);
    }
    return o;
  },
  // vertical resistor, terminals at (x,y) and (x,y+50)
  resV: (x: number, y: number, label = '', lx = 12): string =>
    sch.wire(
      `${x},${y} ${x},${y + 7} ${x + 6},${y + 10} ${x - 6},${y + 16} ${x + 6},${y + 22} ${x - 6},${y + 28} ${x + 6},${y + 34} ${x - 6},${y + 40} ${x},${y + 43} ${x},${y + 50}`,
    ) + (label ? sch.txt(x + lx, y + 29, label, lx < 0 ? 'end' : 'start') : ''),
  // horizontal resistor, terminals at (x,y) and (x+50,y)
  resH: (x: number, y: number, label = ''): string =>
    sch.wire(
      `${x},${y} ${x + 7},${y} ${x + 10},${y - 6} ${x + 16},${y + 6} ${x + 22},${y - 6} ${x + 28},${y + 6} ${x + 34},${y - 6} ${x + 40},${y + 6} ${x + 43},${y} ${x + 50},${y}`,
    ) + (label ? sch.txt(x + 25, y - 12, label, 'middle') : ''),
  // vertical diode, terminals at (x,y) and (x,y+40). dir 'down': anode on top (current flows down). dir 'up': cathode on top.
  diode(x: number, y: number, dir = 'down', label = '', led = false): string {
    const tri =
      dir === 'down'
        ? `${x - 8},${y + 12} ${x + 8},${y + 12} ${x},${y + 26}`
        : `${x - 8},${y + 26} ${x + 8},${y + 26} ${x},${y + 12}`;
    const bar = dir === 'down' ? y + 26 : y + 12;
    let o =
      sch.wire(`${x},${y} ${x},${y + 12}`) +
      `<polygon points="${tri}"/>` +
      sch.wire(`${x - 8},${bar} ${x + 8},${bar}`) +
      sch.wire(`${x},${y + 26} ${x},${y + 40}`);
    if (led)
      o +=
        sch.wire(`${x + 12},${y + 15} ${x + 20},${y + 8} ${x + 16},${y + 9}`) +
        sch.wire(`${x + 20},${y + 8} ${x + 19},${y + 12}`) +
        sch.wire(`${x + 13},${y + 23} ${x + 21},${y + 16} ${x + 17},${y + 17}`) +
        sch.wire(`${x + 21},${y + 16} ${x + 20},${y + 20}`);
    if (label) o += sch.txt(x + (led ? 26 : 14), y + 24, label);
    return o;
  },
  // ground symbol hanging below (x,y)
  gnd: (x: number, y: number): string =>
    sch.wire(`${x},${y} ${x},${y + 8}`) +
    sch.wire(`${x - 10},${y + 8} ${x + 10},${y + 8}`) +
    sch.wire(`${x - 6},${y + 12} ${x + 6},${y + 12}`) +
    sch.wire(`${x - 2},${y + 16} ${x + 2},${y + 16}`),
  // supply rail marker above (x,y)
  rail: (x: number, y: number, label: string): string =>
    sch.wire(`${x},${y} ${x},${y - 8}`) +
    sch.wire(`${x - 9},${y - 8} ${x + 9},${y - 8}`) +
    sch.txt(x, y - 13, label, 'middle'),
  // vertical push-button (normally open), terminals at (x,y) and (x,y+40)
  sw: (x: number, y: number, label = ''): string =>
    sch.wire(`${x},${y} ${x},${y + 12}`) +
    sch.wire(`${x},${y + 28} ${x},${y + 40}`) +
    sch.wire(`${x + 9},${y + 12} ${x + 9},${y + 28}`) +
    sch.wire(`${x + 9},${y + 20} ${x + 17},${y + 20}`) +
    `<circle cx="${x}" cy="${y + 12}" r="2"/><circle cx="${x}" cy="${y + 28}" r="2"/>` +
    (label ? sch.txt(x + 22, y + 24, label) : ''),
  // vertical capacitor, terminals at (x,y) and (x,y+len)
  capV: (x: number, y: number, len: number, label = ''): string =>
    sch.wire(`${x},${y} ${x},${y + len / 2 - 3}`) +
    sch.wire(`${x - 9},${y + len / 2 - 3} ${x + 9},${y + len / 2 - 3}`) +
    sch.wire(`${x - 9},${y + len / 2 + 3} ${x + 9},${y + len / 2 + 3}`) +
    sch.wire(`${x},${y + len / 2 + 3} ${x},${y + len}`) +
    (label ? sch.txt(x + 13, y + len / 2 + 4, label) : ''),
  // N-channel enhancement MOSFET. Gate terminal at (x,y); drain at (x+42,y-26); source at (x+42,y+26)
  nmos: (x: number, y: number, label = ''): string =>
    sch.wire(`${x},${y} ${x + 20},${y}`) +
    sch.wire(`${x + 20},${y - 12} ${x + 20},${y + 12}`) +
    sch.wire(`${x + 26},${y - 15} ${x + 26},${y + 15}`) +
    sch.wire(`${x + 26},${y - 10} ${x + 42},${y - 10} ${x + 42},${y - 26}`) +
    sch.wire(`${x + 26},${y + 10} ${x + 42},${y + 10} ${x + 42},${y + 26}`) +
    sch.wire(`${x + 42},${y + 10} ${x + 42},${y} ${x + 27},${y}`) +
    `<polygon points="${x + 27},${y} ${x + 34},${y - 3.5} ${x + 34},${y + 3.5}" fill="currentColor"/>` +
    sch.txt(x + 10, y - 6, 'G', 'middle') +
    sch.txt(x + 48, y - 14, 'D') +
    sch.txt(x + 48, y + 22, 'S') +
    (label ? sch.txt(x + 60, y + 4, label) : ''),
  // DC motor, terminals at (x,y) and (x,y+40)
  motor: (x: number, y: number, label = ''): string =>
    sch.wire(`${x},${y} ${x},${y + 6}`) +
    `<circle cx="${x}" cy="${y + 20}" r="14" fill="var(--surface)"/>` +
    sch.txt(x, y + 24, 'M', 'middle', 'font-weight="600"') +
    sch.wire(`${x},${y + 34} ${x},${y + 40}`) +
    (label ? sch.txt(x - 20, y + 24, label, 'end') : ''),
};

// Line reference for a code `explain` entry, found by anchor text so it survives edits to the code.
const at = (code: string, a: string | RegExp, z?: string | RegExp) => {
  const L = code.split('\n');
  const hit = (l: string, p: string | RegExp) => (p instanceof RegExp ? p.test(l) : l.includes(p));
  const i = L.findIndex((l) => hit(l, a));
  if (i < 0) throw new Error('labs-a: explain anchor not found: ' + a);
  if (z === undefined) return String(i + 1);
  const j = L.findIndex((l, k) => k >= i && hit(l, z));
  if (j < 0) throw new Error('labs-a: explain end anchor not found: ' + z);
  return `${i + 1}-${j + 1}`;
};

const idfRef = (path: string, title: string, note?: string): RefItem => ({
  title,
  url: `https://github.com/espressif/esp-idf/blob/v6.1/${path}`,
  ...(note ? { note } : {}),
});

const PORTING = `**If you have a different board.** The pin numbers here are for the original ESP32 DevKit (ESP32-WROOM-32 module). On an ESP32-S3 or ESP32-C3 board, different GPIO numbers are the safe ones. That's because the strapping pins, the pins wired to the module's flash, and the USB D+/D− pins sit in different places (USB is GPIO20/19 on the S3 and GPIO19/18 on the C3).

To move the project over, open your board's pinout and the *Strapping pins* and *Pin definitions* sections of the chip datasheet. Pick a free GPIO that is none of those, and change the \`#define\` at the top of the file. Nothing else in the code depends on the pin number unless this project says so.`;

const CURRENT_NOTE = `How much current can one pin safely supply? The ESP32 datasheet (v5.3, Table 5-3 *DC Characteristics*) doesn't give you a working figure. It gives only *typical* drive capability, about 40 mA sourcing and 28 mA sinking with the drive strength at maximum, and no recommended per-pin working current.

It also has no 5 V-tolerance statement: an input may not go above VDD + 0.3 V.

So when this course tells you to keep each GPIO to a few mA and use a transistor for anything heavier, treat that as conservative practice. It isn't a number from the datasheet.`;

const skills: Skill[] = [
  {
    id: 'esp-pa-idf-project',
    name: 'Create, build, flash and monitor an ESP-IDF project from the command line',
    track: 'programming',
  },
  {
    id: 'esp-pa-gpio-out',
    name: 'Configure and drive a GPIO output and name the registers the driver call ends up writing',
    track: 'programming',
  },
  {
    id: 'esp-pa-led-circuit',
    name: 'Size an LED series resistor and confirm the current with a multimeter',
    track: 'hardware',
  },
  {
    id: 'esp-pa-debounce',
    name: 'Read a mechanical button reliably by polling and by interrupt with software debounce',
    track: 'programming',
  },
  {
    id: 'esp-pa-isr-queue',
    name: 'Hand an event from a GPIO interrupt handler to a task through a FreeRTOS queue',
    track: 'programming',
  },
  {
    id: 'esp-pa-ledc',
    name: 'Configure LEDC PWM and choose frequency and resolution for a given load',
    track: 'programming',
  },
  {
    id: 'esp-pa-mosfet-driver',
    name: 'Build a low-side MOSFET driver with flyback diode and separate supply for an inductive load',
    track: 'hardware',
  },
  {
    id: 'esp-pa-adc-measure',
    name: 'Take calibrated, averaged ADC readings and convert them to a physical quantity',
    track: 'programming',
  },
  {
    id: 'esp-pa-i2c-bringup',
    name: 'Bring up an I2C device in stages: scan the bus, read an ID register, then read data',
    track: 'hardware',
  },
  {
    id: 'esp-pa-datasheet-driver',
    name: 'Write a register-level sensor driver from the datasheet register map and test its arithmetic on a PC',
    track: 'programming',
  },
];

/* =====================================================================================
 * Project 1: LED control and GPIO fundamentals
 * ===================================================================================== */
const P1_HELLO = String.raw`#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_log.h"

static const char *TAG = "p1";

void app_main(void)
{
    int n = 0;
    while (1) {
        ESP_LOGI(TAG, "alive %d", n++);
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}`;

const P1_CMAKE_TOP = String.raw`# p1_led/CMakeLists.txt  (project level)
cmake_minimum_required(VERSION 3.22)
include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(p1_led)`;

const P1_CMAKE_MAIN = String.raw`# p1_led/main/CMakeLists.txt  (the "main" component)
idf_component_register(SRCS "main.c"
                       INCLUDE_DIRS ".")`;

const P1_STEADY = String.raw`#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_err.h"
#include "esp_log.h"

#define LED_GPIO GPIO_NUM_18

static const char *TAG = "p1";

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

    gpio_dump_io_configuration(stdout, 1ULL << LED_GPIO);   /* print what the pin is now */

    ESP_ERROR_CHECK(gpio_set_level(LED_GPIO, 1));
    ESP_LOGI(TAG, "LED pin driven high");

    while (1) {
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}`;

const P1_FINAL = String.raw`#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_err.h"
#include "esp_log.h"

#define LED_GPIO   GPIO_NUM_18
#define HALF_MS    500

static const char *TAG = "p1";

void app_main(void)
{
    const gpio_config_t led_cfg = {
        .pin_bit_mask = 1ULL << LED_GPIO,
        .mode         = GPIO_MODE_INPUT_OUTPUT,
        .pull_up_en   = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_DISABLE,
    };
    ESP_ERROR_CHECK(gpio_config(&led_cfg));

    int on = 0;
    while (1) {
        on = !on;
        gpio_set_level(LED_GPIO, on);
        ESP_LOGI(TAG, "wrote %d, pin reads %d", on, gpio_get_level(LED_GPIO));
        vTaskDelay(pdMS_TO_TICKS(HALF_MS));
    }
}`;

const P1_REG = String.raw`#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_err.h"
#include "soc/soc.h"        /* REG_WRITE, REG_READ, BIT */
#include "soc/gpio_reg.h"   /* GPIO_OUT_W1TS_REG, GPIO_OUT_W1TC_REG, GPIO_OUT_REG */

#define LED_GPIO GPIO_NUM_18   /* this register-level version only handles GPIO0..31 */

void app_main(void)
{
    const gpio_config_t led_cfg = {
        .pin_bit_mask = 1ULL << LED_GPIO,
        .mode         = GPIO_MODE_OUTPUT,
    };
    ESP_ERROR_CHECK(gpio_config(&led_cfg));       /* let the driver do the routing once */

    while (1) {
        REG_WRITE(GPIO_OUT_W1TS_REG, BIT(LED_GPIO));          /* write-1-to-set   */
        printf("GPIO_OUT = 0x%08x\n", (unsigned)REG_READ(GPIO_OUT_REG));
        vTaskDelay(pdMS_TO_TICKS(500));
        REG_WRITE(GPIO_OUT_W1TC_REG, BIT(LED_GPIO));          /* write-1-to-clear */
        printf("GPIO_OUT = 0x%08x\n", (unsigned)REG_READ(GPIO_OUT_REG));
        vTaskDelay(pdMS_TO_TICKS(500));
    }
}`;

const P1_FIG =
  sch.open(430, 230, 'Schematic: GPIO18 through a 330 ohm resistor to a red LED to ground') +
  sch.box(20, 30, 130, 170, 'ESP32 DevKit', [
    [80, 'GPIO18'],
    [180, 'GND'],
  ]) +
  sch.wire('162,80 200,80', 'stroke="var(--sig1)"') +
  sch.resH(200, 80, 'R1 330 Ω') +
  sch.wire('250,80 310,80 310,95', 'stroke="var(--sig1)"') +
  sch.diode(310, 95, 'down', 'D1 red LED', true) +
  sch.wire('310,135 310,180 162,180') +
  sch.dot(310, 180) +
  sch.gnd(310, 180) +
  sch.txt(302, 90, 'anode', 'end', 'font-size="10" opacity=".75"') +
  sch.txt(302, 148, 'cathode', 'end', 'font-size="10" opacity=".75"') +
  sch.wire('180,100 222,100 216,97', 'stroke-width="1"') +
  sch.wire('222,100 216,103', 'stroke-width="1"') +
  sch.txt(200, 114, 'I ≈ 4 mA', 'middle', 'font-size="10"') +
  sch.close;

const p1: Lab = {
  id: 'esp-p1',
  title: 'Project 1: LED control and GPIO fundamentals',
  kind: 'Project',
  minutes: 120,
  summary:
    "You'll get the toolchain round trip working, light one LED through a resistor you've calculated, and follow gpio_set_level() down to the register that moves the pin.",
  skills: ['esp-pa-idf-project', 'esp-pa-gpio-out', 'esp-pa-led-circuit'],
  objectives: [
    'Create an ESP-IDF project from two CMake files and one C file, then build it, flash it and watch its output in the monitor.',
    "Choose a series resistor for an LED from the supply voltage, the LED's forward voltage and the current you want, then confirm that current by measuring it.",
    'Configure a pin as a push-pull output with `gpio_config()` and explain what the call changes in IO_MUX and the GPIO registers.',
    'Explain why `gpio_get_level()` returns 0 on an output-only pin, and why a loop with no delay in it trips the task watchdog.',
    'Drive the pin by writing the set/clear registers yourself, and say why separate set and clear registers exist.',
  ],
  hardware: [
    'ESP32 DevKit board (ESP32-WROOM-32 module) and a USB data cable. An ESP32-S3 or ESP32-C3 board works with a different pin number.',
    'Solderless breadboard and 3 jumper wires.',
    '1 × red 5 mm LED. Red has the lowest forward voltage (roughly 1.8–2.0 V), which leaves the most headroom from a 3.3 V pin.',
    '1 × 330 Ω resistor (orange-orange-brown). Chosen to give about 4 mA: clearly visible and well inside a conservative GPIO budget.',
    '1 × 1 kΩ and 1 × 100 Ω resistor for the comparison in step 4 and the load test in step 6.',
    'Multimeter with DC volts and continuity ranges.',
  ],
  software: [
    'ESP-IDF v6.1 installed with the ESP-IDF Installation Manager (`eim install`), and a terminal where `idf.py --version` works.',
    'A serial terminal is not needed: `idf.py monitor` is used throughout.',
    'A text editor.',
  ],
  background: [
    `## What a GPIO output is, electrically

When your code "sets a pin high", what happens inside the chip? A **push-pull output** is two transistors. One connects the pin to the 3.3 V rail, the other connects it to ground, and the output register decides which one is on. So "set the pin high" means "turn on the top transistor".

With the top transistor on, the pin behaves like a 3.3 V source with a small internal resistance. The chip doesn't decide how much current flows. That's decided entirely by what you connected outside.

That's why an LED needs a series resistor. An LED is a diode: below its **forward voltage** (the voltage at which it starts to conduct) almost nothing flows, and above it the current rises very steeply. If you connect an LED straight from a 3.3 V pin to ground, the only things limiting the current are the pin transistor and the LED itself. A resistor in series makes the current predictable:

\`I = (V_pin − V_f) / R\`

The resistor sees whatever voltage is left after the LED has taken its forward voltage, and Ohm's law turns that leftover voltage into a current you chose.

## What the driver has to set up before a write reaches the pin

On the ESP32, a **pad** (the physical connection that comes out as a pin) can be connected to many internal signals. So three things have to be right before a write to the output register reaches the pin:

1. **IO_MUX** selects which function owns the pad. The driver selects the plain GPIO function.
2. **The GPIO matrix** selects which internal signal drives the pad's output. The driver selects the special "simple GPIO output" signal, which is the bit in \`GPIO_OUT_REG\`.
3. **The output enable** bit for the pin in \`GPIO_ENABLE_REG\` turns the pad driver on. Without it the pin stays high-impedance (connected to neither rail) whatever the output register says.

\`gpio_config()\` does all three. After that, \`gpio_set_level()\` only has to write one bit.`,
    {
      t: 'callout',
      kind: 'why',
      md: `Why not write the output register yourself from the start? You will, in step 7. But the routing in points 1 to 3 differs between chips, and that's exactly the part the driver hides from you. This project is about learning which half is portable and which half isn't.`,
    },
    { t: 'callout', kind: 'warn', title: 'How much current a pin can give', md: CURRENT_NOTE },
    `## Why we use GPIO18

Not every pin on the original ESP32 is a good choice for a first experiment. Here are the ones to stay away from, and why:

- GPIO0, 2, 5, 12 and 15 are **strapping pins**: the chip samples them at reset to decide how to boot.
- GPIO6 to 11 are wired to the module's flash.
- GPIO34 to 39 are input-only.
- GPIO1 and GPIO3 carry the serial console on most DevKits.

GPIO18 is none of these.

${PORTING}`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption: 'The wiring, one connection per row. Unplug USB while you wire.',
      text: String.raw`
From                      To                         Why
------------------------  -------------------------  ----------------------------------
DevKit GPIO18 (D18)       R1 330 ohm, lead A         current-limited output
R1 330 ohm, lead B        LED anode (longer leg)     series path, order does not matter
LED cathode (shorter leg, DevKit GND                 return path
  flat side of the rim)
`,
    },
    {
      t: 'figure',
      svg: P1_FIG,
      caption:
        'GPIO18 supplies ("sources") current through R1 and D1 to ground. The LED is on when the pin is high, which is called "active high".',
    },
    {
      t: 'widget',
      name: 'led-resistor',
      props: { vsupply: 3.3, vf: 1.9, challenge: 'gpio-3v3-red' },
      caption:
        'Try some resistor values here before you build anything. Watch what happens to the current as you go below about 100 Ω.',
    },
    {
      t: 'widget',
      name: 'breadboard',
      props: { challenge: 'led' },
      caption:
        "Place the resistor and LED on a simulated breadboard first. The simulation checks the DC circuit. It doesn't model your particular LED.",
    },
  ],
  steps: [
    {
      title: 'Work out the resistor before touching hardware',
      blocks: [
        `Start with what you want: an LED that's clearly visible on a desk. How much current does that take? A modern red LED is clearly visible at 2 to 5 mA, far below the 20 mA printed on many kit bags.

For the calculation, assume the pin sits at 3.3 V when it's high and the LED drops 1.9 V.`,
        {
          t: 'exercise',
          prompt: 'With a 330 Ω resistor, V_pin = 3.3 V and V_f = 1.9 V, what current flows, in mA?',
          hints: [
            "The resistor doesn't see the full 3.3 V. It sees only what's left after the LED has taken its share.",
            'Put the numbers into the formula from the background: I = (3.3 − 1.9) / 330.',
          ],
          answer: { type: 'number', value: 4.24, tol: 0.15, unit: 'mA' },
          solution: `The LED takes 1.9 V of the 3.3 V, which leaves 1.4 V across the resistor. So the current is (3.3 − 1.9) V / 330 Ω = 1.4 / 330 ≈ **4.2 mA**.

It's worth checking the resistor can take that. It dissipates 1.4 V × 4.2 mA ≈ 6 mW, far below a ¼ W rating, so any through-hole resistor will do.`,
        },
        {
          t: 'callout',
          kind: 'decision',
          md: `**Why 330 Ω and not 100 Ω or 1 kΩ?** Let's look at what each one gives you.

100 Ω gives about 14 mA. That's bright, but it's several times what an indicator needs, and every milliamp comes out of the same regulator and the same chip-wide budget as your other pins.

1 kΩ gives about 1.4 mA. That's fine in a dim room and hard to see in daylight.

330 Ω is a standard E12 value in the middle. In a product you'd also take battery life into account when you choose.`,
        },
      ],
    },
    {
      title: 'Create the project and prove the round trip',
      blocks: [
        `Before any hardware is involved, prove that you can build a program, flash it and see its output. Then if a later step fails, you'll know the toolchain isn't the cause.

Create a directory \`p1_led\` with this layout:

\`\`\`
p1_led/
  CMakeLists.txt
  main/
    CMakeLists.txt
    main.c
\`\`\``,
        {
          t: 'code',
          lang: 'cmake',
          status: 'idf-built',
          code: P1_CMAKE_TOP,
          caption: 'The project-level CMakeLists.txt',
          explain: [
            {
              lines: '3',
              md: 'This line pulls in the ESP-IDF build system. `IDF_PATH` is set for you by the environment that the installer activates.',
            },
            {
              lines: '4',
              md: 'This names the project. The name decides what the firmware image is called: it will be `build/p1_led.bin`.',
            },
          ],
        },
        {
          t: 'code',
          lang: 'cmake',
          status: 'idf-built',
          code: P1_CMAKE_MAIN,
          caption: 'main/CMakeLists.txt, which describes the one component in this project',
          explain: [
            {
              lines: '2-3',
              md: "This registers one component called `main` with one source file. There's no `REQUIRES` or `PRIV_REQUIRES` line, and in that case the `main` component may use every component in the build.\n\nYou'll see a difference if you read ESP-IDF's own v6.1 examples. They add `idf_build_set_property(MINIMAL_BUILD ON)` to the project-level file to shorten the build. With that line, `main` sees only the components it names, so you would add `PRIV_REQUIRES esp_driver_gpio` here for `driver/gpio.h` (and `esp_driver_ledc`, `esp_adc`, `esp_driver_i2c`, `esp_timer` in the later projects).",
            },
          ],
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P1_HELLO,
          caption: 'main/main.c, first version: no hardware yet',
          explain: [
            {
              lines: '8',
              md: "`app_main` looks like the start of the program, but it isn't the reset vector (the first code the CPU runs after reset). The ROM, the second-stage bootloader and the ESP-IDF startup code all run first. They start FreeRTOS, and then `app_main` is called from a task named `main`.",
            },
            {
              lines: '13',
              md: '`vTaskDelay` blocks this task for the given time. While it is blocked, the scheduler runs other tasks, including the idle task. Step 5 shows what goes wrong without it.',
            },
          ],
        },
        `Then run these from the project directory:

\`\`\`
idf.py set-target esp32
idf.py build
idf.py -p PORT flash monitor
\`\`\`

\`PORT\` is something like \`/dev/ttyUSB0\` on Linux or \`COM5\` on Windows. If you have one of the other chips, use \`esp32s3\` or \`esp32c3\` as the target. To leave the monitor, press \`Ctrl+]\`.

**You should see** a boot log first: ROM messages, then the bootloader, then lines tagged \`I (…)\`. After that comes \`I (…) p1: alive 0\`, \`alive 1\`, … once per second.`,
        {
          t: 'callout',
          kind: 'note',
          md: `If the flash step waits at \`Connecting....\` and then fails, hold the board's BOOT button while it connects. BOOT pulls GPIO0 low at reset, and that's the strapping condition that makes the chip start its ROM serial bootloader. Most DevKits do this for you through the USB-serial chip's DTR/RTS lines, but not all of them.`,
        },
      ],
    },
    {
      title: 'Wire the LED and test it without firmware',
      blocks: [
        `Unplug USB. Build the circuit from the wiring table, **except** leave the resistor's first lead unconnected instead of putting it on GPIO18.

Plug USB back in and touch that free resistor lead to the DevKit's \`3V3\` pin.

**You should see** the LED light. If it doesn't, either the LED is in backwards or a breadboard row isn't connected the way you think it is. Fix that now, while no code is involved.

Notice what this test did. It separated "is my circuit right?" from "is my code right?", and that separation is the most useful debugging habit there is.

Now move the lead to GPIO18. The LED should be off, or flicker briefly at reset. That's because after reset the pin is a high-impedance input, so it drives nothing.`,
        {
          t: 'callout',
          kind: 'mistake',
          md: `**Plugging the LED and resistor into the same breadboard row.** A breadboard row is one metal strip. If both leads of a part sit in the same row, the strip shorts them together and the current bypasses the part. Think of it this way: each junction in the schematic is one row, and each part has to span two rows.`,
        },
      ],
    },
    {
      title: 'Configure the pin and drive it high',
      blocks: [
        {
          t: 'predict',
          q: 'The code below configures GPIO18 as an output and then prints the pin configuration **before** writing a level. Is the LED on or off at the moment of the print?',
          choices: [
            {
              t: 'Off: the pin is now driven, and the output register bit is still 0',
              ok: true,
              why: 'Enabling the output driver connects the pin to whatever the output register says, and after reset that bit is 0. So the pin goes from floating to being actively driven low, and the LED stays off.',
            },
            {
              t: 'On: enabling an output driver makes the pin go high until told otherwise',
              why: 'Output enable only turns the pad driver on. The level it drives comes from a separate register bit, and nothing has written that bit yet.',
            },
            {
              t: 'Undefined: the pin keeps floating until `gpio_set_level` is first called',
              why: 'The pin did float before gpio_config ran. But once the output is enabled, one of the two pin transistors is always on, so the level is defined from that moment.',
            },
          ],
          reveal:
            "This matters in real designs, because there are two windows to think about. Between reset and your `gpio_config` call the pin floats. Between `gpio_config` and your first write it's low. If the load must never see a wrong level (a motor driver or a relay, for example), you add an external pull resistor to cover the floating window, and you write the level register *before* you enable the output.",
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P1_STEADY,
          caption: 'main/main.c, second version: the LED steadily on',
        },
        `Build, flash and monitor.

**You should see** the LED on, steadily. In the monitor you should see a block of text about IO 18, printed by \`gpio_dump_io_configuration\`. It reports pull-up and pull-down disabled, output enabled, input disabled, and a function-select line saying the pad is in GPIO mode. The exact wording depends on the IDF version.

**Now measure.** In step 1 you calculated the current. Here you check it. Set the multimeter to DC volts and put the black probe on GND:
- Red probe on GPIO18: you should see close to 3.3 V. It's a little lower because the pin transistor has some resistance.
- Red probe on the LED anode: you should see the LED's forward voltage, about 1.8 to 2.0 V for red.
- The difference between those two readings is the voltage across R1. Divide it by 330 Ω to get the current. You should get roughly 4 mA. Write the three numbers in your notebook.

If you have the other resistors, swap R1 for 1 kΩ and then 100 Ω and repeat. Notice that the LED voltage barely moves while the current changes by a factor of ten. That's the steep diode curve from the background section, seen on your own meter.`,
      ],
    },
    {
      title: 'Blink, and find out what the delay is for',
      blocks: [
        `Replace the steady \`while\` loop with one that toggles a variable, writes it to the pin with \`gpio_set_level\`, and then calls \`vTaskDelay(pdMS_TO_TICKS(500))\`. Keep the log line. Write this yourself before you look at the complete version in the next step.

**You should see** the LED change state twice a second, with a log line each time.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise A.** A classmate "simplifies" the loop by replacing \`vTaskDelay\` with a counting loop:

The LED blinks, but every few seconds the monitor prints an error that starts \`task_wdt: Task watchdog got triggered\` and names \`IDLE0\`. Why, and what is the fix?`,
          code: String.raw`while (1) {
    on = !on;
    gpio_set_level(LED_GPIO, on);
    for (volatile int i = 0; i < 3000000; i++) { }   /* "delay" */
}`,
          hints: [
            "While the counting loop runs, which task has the CPU? And which tasks don't get it?",
            "The watchdog message names the task that failed to run. That isn't the same as the task that caused the problem.",
            'The idle task has the lowest priority, so it runs only when every other task on that core is blocked. Does the `main` task ever block here?',
          ],
          solution: `The \`main\` task never blocks, so it's always ready to run. It also has a higher priority than the idle task on the same core. Put those together and the idle task never gets the CPU.

Why does anyone care whether the idle task runs? It does housekeeping, such as freeing the memory of deleted tasks. ESP-IDF's task watchdog expects it to run regularly, and reports when it has been starved for several seconds. That's the message you're seeing, and it names \`IDLE0\` because that's the task that was starved.

The fix is to block the task and stop burning cycles. \`vTaskDelay()\` puts the task in the Blocked state until the tick count is reached, and the scheduler runs the idle task in the meantime.

A busy loop is also a bad timer for a second reason: how long it takes changes with compiler optimisation and CPU frequency.`,
        },
      ],
    },
    {
      title: 'Read the pin back',
      blocks: [
        `Can the program check that the pin did what it was told? Add \`gpio_get_level(LED_GPIO)\` to the log line, so that each line shows the value you wrote and the value you read back. For now, keep \`.mode = GPIO_MODE_OUTPUT\`.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise B.** With \`GPIO_MODE_OUTPUT\`, the log shows \`wrote 1, pin reads 0\` while the LED is visibly on. The multimeter says 3.2 V on the pin. Which is wrong: the pin, the meter or the read? What one-word change fixes the log?`,
          hints: [
            'Look again at the IO dump from step 4. One of its lines is about the input side of the pad. What did it say?',
            'A pad has an output driver and a separate input buffer, and each has its own enable bit. Which one does the read depend on?',
          ],
          answer: {
            type: 'text',
            accept: ['INPUT_OUTPUT', 'input.?output', 'input (buffer|enable)'],
            nudge: 'Name the GPIO mode that enables both halves of the pad.',
          },
          solution: `The pin and the meter are both right. The read is wrong, and the reason is mechanical. \`gpio_get_level\` reads the input register, and in \`GPIO_MODE_OUTPUT\` the pad's **input buffer is disabled**. With nothing feeding it, that register bit stays 0.

The fix is to change the mode to \`GPIO_MODE_INPUT_OUTPUT\`. The pad then drives the pin and samples it as well, so you read the real pin level.

Reading the input register is more useful than reading back the output register. If the pin is shorted to ground, the output register still says 1, but the input register says 0.`,
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P1_FINAL,
          caption: 'main/main.c, complete blink with read-back',
        },
        `**You should see** \`wrote 1, pin reads 1\` and \`wrote 0, pin reads 0\` alternating.

Now load the pin on purpose, to see what the read-back can and can't tell you. With the program running, connect GPIO18 to GND **through the 1 kΩ resistor**. Never use a bare wire, and don't use the 100 Ω part: that would draw about 33 mA from one pin, far more than a design should ask of it. With 1 kΩ, about 3.3 V / 1 kΩ = 3.3 mA flows in addition to the LED current.

Predict two things before you look: what the log line will say, and whether your meter will see the pin voltage change.

Then measure the pin voltage with and without the extra load. You should see it fall by a few tens of millivolts. The output stage has some resistance, so more current means a slightly lower high level.

Compare the loaded level with the thresholds in the datasheet's Table 5-3. A level above 0.75 × VDD (about 2.5 V) is guaranteed to read 1. A level below 0.25 × VDD (about 0.8 V) is guaranteed to read 0. In between, the datasheet promises nothing.

The read-back stays 1, and that's the lesson of this experiment: reading an output pin back tells you the voltage at the pin. It doesn't tell you whether the load behind the pin is healthy.

Last, use your two voltage readings and the 3.3 mA to estimate the output resistance of the pin (ΔV / ΔI), and write it in your notebook.`,
      ],
    },
    {
      title: 'Go underneath the driver: write the registers yourself',
      blocks: [
        `The driver's \`gpio_set_level\` ends in a single register write. In this step you do that write yourself.

The GPIO peripheral has three registers for the output latch of pins 0 to 31. (The **latch** is the stored bit that holds each pin's output level.) They are \`GPIO_OUT_REG\` (the latch itself), \`GPIO_OUT_W1TS_REG\` (write 1 to set) and \`GPIO_OUT_W1TC_REG\` (write 1 to clear).

Here's how the set register behaves. Writing a 1 bit to W1TS sets that bit of the latch and leaves every other bit alone. The 0 bits in what you write do nothing. W1TC works the same way for clearing.`,
        {
          t: 'predict',
          q: 'Why does the hardware provide separate set and clear registers when `GPIO_OUT_REG |= BIT(18)` would also set the bit?',
          choices: [
            {
              t: 'Because `|=` reads, modifies and writes back, and another context can interleave',
              ok: true,
              why: "The read-modify-write sequence isn't atomic, meaning it can be interrupted partway through. If an ISR or the other core changes a different pin between your read and your write, your write puts the old value back and that change is lost. A single write to W1TS can't lose anything.",
            },
            {
              t: 'Because the output register itself is read-only and can be changed only through them',
              why: 'You can both read and write it. The trouble with writing it is what happens to the other 31 bits when two pieces of code do so at the same time.',
            },
            {
              t: 'Because one write is faster than three steps, and LEDs need precise edge timing',
              why: "An LED can't tell a few nanoseconds apart, so speed isn't the reason. Think about what happens when several contexts share one register.",
            },
          ],
          reveal:
            'This is called a lost-update race, and you\'ll meet the same one with shared variables in the RTOS section. For GPIO, hardware designers remove it by making "set" and "clear" single write operations.',
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P1_REG,
          caption:
            'main/main.c, the register-level variant. The ESP32, ESP32-S3 and ESP32-C3 all have these three registers for GPIO0 to 31.',
        },
        `**You should see** the same blink as before, and \`GPIO_OUT = 0x00040000\` alternating with \`0x00000000\`. Other bits may be set if other code drives pins. \`0x00040000\` is bit 18, which is our pin.

Now for the experiment that shows what the driver call was for. Delete the \`gpio_config\` call, rebuild and flash.

**You should see** the printed register value still alternate while the LED stays dark. The latch is changing, but nothing connects it to the pad, because output enable is off. That's point 3 from the background section.`,
      ],
    },
    {
      title: 'Diagnose a wiring variant',
      blocks: [
        {
          t: 'exercise',
          prompt: `**Debugging exercise C.** Another bench has the *same firmware* as your step 6 but the LED is lit when the log says \`wrote 0\` and dark when it says \`wrote 1\`. The read-back agrees with the written value every time. Their wiring is: \`3V3 → LED anode\`, \`LED cathode → 330 Ω → GPIO18\`. Is anything broken? What is this arrangement called and when would you choose it?`,
          hints: [
            'Trace the current path when the pin is low. Which of the two pin transistors is on, and where does it connect the pin?',
            "Now trace it when the pin is high. What's the voltage across the LED and resistor together?",
          ],
          solution: `Nothing is broken. The LED is wired **active-low**, which means it lights when the pin is low.

Trace the current to see why. When the pin is low, the bottom pin transistor connects the cathode side to ground, and current flows from 3V3 through the LED and resistor into the pin. We say the pin *sinks* current. When the pin is high, both ends of the LED-resistor chain are at 3.3 V, so there's no voltage across it and no current flows.

When would you choose this arrangement? When a pin can sink more than it can source (true of some chips, so check the datasheet), when the pin is open-drain, or when the LED runs from a different rail than the logic.

In firmware, hide the polarity behind one function such as \`led_set(bool on)\`, so the rest of the code never needs to know which way round the LED is wired.`,
        },
        {
          t: 'exercise',
          prompt: `**Debugging exercise D.** Someone moves the LED to the pin labelled \`D34\` because it was closer, and changes \`LED_GPIO\` to \`GPIO_NUM_34\`. The program builds. What happens at run time on an original ESP32, and where would you have found this out before wiring?`,
          hints: [
            'What does a pad need in order to drive a level? Does every pad have it?',
            'Look at the list of pins to avoid in the background section, and find the range this pin falls in.',
          ],
          solution: `GPIO34 to 39 on the original ESP32 are **input-only**: those pads have no output driver at all, so there's nothing that could drive the LED.

\`gpio_config\` refuses an output mode on these pins. In ESP-IDF v6.1 it logs \`gpio: GPIO can only be used as input mode\` and returns \`ESP_ERR_INVALID_ARG\`. \`ESP_ERROR_CHECK\` then aborts and reboots, so what you'd see is a reboot loop with that line in it. The LED never lights.

You'd have found this out in the pin table in the datasheet, or in the ESP-IDF GPIO documentation for your chip. Check there before you choose a pin.`,
        },
      ],
    },
  ],
  walkthrough: [
    `Let's follow one call all the way from C to copper, using the complete program from step 6. For each line, the note says which register it ends up changing.`,
    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      code: P1_FINAL,
      caption: 'The final program again, annotated',
      explain: [
        {
          lines: at(P1_FINAL, '.pin_bit_mask'),
          md: '`pin_bit_mask` is a 64-bit mask with one bit per GPIO number, which is how one call can configure several pins. `1ULL << 18` is bit 18.\n\nA classic bug is to write `LED_GPIO` here in place of the shift. The value 18 is binary 10010, and as a mask that selects GPIO1 and GPIO4.',
        },
        {
          lines: at(P1_FINAL, '.mode'),
          md: "`GPIO_MODE_INPUT_OUTPUT` makes the driver do two things. It sets the pin's bit in the output-enable register (through `GPIO_ENABLE_W1TS_REG`), and it sets the input-enable bit in the pad's IO_MUX register.\n\nPush-pull is the default. Open-drain is a separate mode that sets the pad-driver bit in the pin's `GPIO_PINn_REG`.",
        },
        {
          lines: at(P1_FINAL, '.pull_up_en', '.pull_down_en'),
          md: "The pull resistors are bits in the pad's IO_MUX register. (Some pads are also controlled through the RTC IO block, and the driver handles that for you.) We leave both off because an actively driven output doesn't need a pull.",
        },
        {
          lines: at(P1_FINAL, '.intr_type'),
          md: "We don't want an interrupt from this pin, so the interrupt-type field of `GPIO_PINn_REG` is cleared.",
        },
        {
          lines: at(P1_FINAL, 'gpio_config(&led_cfg)'),
          md: '`gpio_config` does the routing as well. It selects the GPIO function in IO_MUX, and it routes the "simple GPIO output" signal to the pad through the GPIO matrix output-select register for this pin.\n\n`ESP_ERROR_CHECK` wraps the call. If the call returns anything but `ESP_OK`, it aborts and prints a file and line number.',
        },
        {
          lines: at(P1_FINAL, 'gpio_set_level'),
          md: '`gpio_set_level` writes `1 << 18` to `GPIO_OUT_W1TS_REG` or `GPIO_OUT_W1TC_REG`, depending on the level you asked for. (For pins 32 and above there is a second register set.) That is one bus write, and the pin transistor switches a few nanoseconds later.',
        },
        {
          lines: at(P1_FINAL, 'ESP_LOGI'),
          md: '`gpio_get_level` reads `GPIO_IN_REG` and shifts out bit 18.\n\n`ESP_LOGI` formats the message into a buffer and sends it to UART0, which the USB-serial chip forwards to your PC. That takes time: at 115200 baud a 40-character line needs about 3.5 ms to leave the chip.',
        },
        {
          lines: at(P1_FINAL, 'vTaskDelay'),
          md: '`pdMS_TO_TICKS(500)` converts milliseconds to scheduler ticks. With the default 100 Hz tick, 500 ms is 50 ticks. The task is moved to the Blocked list, and the tick interrupt moves it back when the count is reached.',
        },
      ],
    },
    `**What carries over to other chips.** The three C calls work unchanged on every ESP32-family chip. The register *names* \`GPIO_OUT_W1TS_REG\` and \`GPIO_OUT_W1TC_REG\` also exist on the S3 and C3, but their addresses, the IO_MUX layout and the number of pins differ. So don't copy addresses between chips. Look them up in the *IO MUX and GPIO Matrix* chapter of the Technical Reference Manual for the chip you have.`,
  ],
  testing: [
    `Work down this list from top to bottom. Each row is one observation, how to get it, and what you should see.

| Check | How | You should see |
|---|---|---|
| Toolchain round trip | \`idf.py flash monitor\` with the step 2 program | \`alive N\` once per second |
| LED polarity | Free resistor lead touched to 3V3 | LED lit |
| High level | DC volts, GPIO18 to GND, steady-on program | about 3.2 to 3.3 V |
| LED forward voltage | DC volts, LED anode to GND | about 1.8 to 2.0 V (red) |
| LED current | (V_GPIO18 − V_anode) / 330 Ω | about 4 mA |
| Blink period | Count 20 flashes against a clock | 20 s ± 1 s (period 1 s) |
| Read-back | Monitor output, final program | written and read values equal |
| Low level | DC volts on GPIO18 while the LED is off (lengthen the delay to 5 s to catch it) | under 0.1 V |

**If you have a logic analyser** (any 8-channel USB analyser with PulseView will do): put channel 0 on GPIO18 and the ground clip on GND, and sample at 1 MHz for 5 s. You should see a square wave with 500 ms high and 500 ms low.

Measure the period with the cursors. It will be a whole number of 10 ms ticks plus the time the log line takes. Note how far it is from exactly 1.000 s, and explain the difference.`,
    {
      t: 'callout',
      kind: 'hw',
      md: `A multimeter on DC volts shows the *average* of a fast-changing signal. This blink is only 1 Hz, so the reading will swing visibly between two values. Keep that in mind for project 3, where the same averaging becomes useful.`,
    },
  ],
  troubleshooting: [
    {
      symptom: '`idf.py flash` ends with "Failed to connect" or keeps printing `Connecting.....`',
      cause:
        "The chip didn't enter the ROM serial bootloader, or the cable is a charge-only one with no data wires, or you chose the wrong port.",
      fix: 'Hold BOOT while it connects. Try another cable. To find the right port, list the ports before and after you plug the board in and see which one appears. On Linux, check that your user is in the group that owns the serial device.',
    },
    {
      symptom: 'The monitor shows unreadable characters',
      cause:
        "The monitor and the console UART aren't using the same baud rate, or the board has a non-default crystal.",
      fix: "Use `idf.py monitor`, which reads the baud rate from the project configuration. If only the very first ROM lines are garbled, the crystal frequency setting in menuconfig doesn't match the board.",
    },
    {
      symptom: 'The LED never lights, but the log looks right',
      cause:
        'The LED is in backwards, a lead is in the wrong breadboard row, or the jumper is on a different DevKit pin than GPIO18.',
      fix: "Repeat the step 3 test with the lead on 3V3. Then measure GPIO18 to GND. If it toggles between 0 and 3.3 V, the fault is after the pin. If it doesn't, you're on the wrong pin.",
    },
    {
      symptom: 'The LED is on but very dim',
      cause:
        'The resistor is 33 kΩ or 330 kΩ and not 330 Ω (the colour bands are easy to misread), or the LED is a high-V_f colour (blue, white) that has little headroom from 3.3 V.',
      fix: 'Take the resistor out of the circuit and measure it with the multimeter. For blue or white LEDs, redo the calculation with V_f ≈ 3 V. You will find that very little voltage is left for the resistor.',
    },
    {
      symptom:
        'The board reboots in a loop, and the log shows `gpio: GPIO can only be used as input mode` or `gpio: GPIO_PIN mask error` and then `abort()`',
      cause:
        "`gpio_config` rejected the request. Either you used an input-only pin as an output, or the mask has a bit set for a pin that doesn't exist on this chip.",
      fix: 'Read the error line, because it says which of the two it is. Pick a valid output pin for your chip and check that the mask is `1ULL << pin`.',
    },
    {
      symptom: '`task_wdt: Task watchdog got triggered` every few seconds',
      cause: 'A loop in your task never blocks, so the idle task never gets to run.',
      fix: 'Call `vTaskDelay` (or block on a queue) inside every infinite loop.',
    },
    {
      symptom: "The board won't boot or flash once the LED is connected",
      cause:
        'The LED is on a strapping pin (GPIO0, 2, 5, 12 or 15 on the original ESP32), and its load changes the level the chip samples at reset.',
      fix: 'Move the LED to a pin that is not a strapping pin, such as GPIO18.',
    },
    {
      symptom: 'The read-back is always 0',
      cause: 'The pin is configured as `GPIO_MODE_OUTPUT`, so its input buffer is off.',
      fix: 'Use `GPIO_MODE_INPUT_OUTPUT` if you need to read the pin.',
    },
  ],
  challenge: `**Morse beacon with a measured power budget.** This one is yours to work out, and no solution is given.

1. Make the LED send a short text of your choice in Morse code. Use a table-driven design: the timing unit and the text are constants, and there's no \`if\` chain per letter.
2. All timing must come from \`vTaskDelay\`, and the task watchdog must stay quiet.
3. Add a second LED of a different colour on another safe pin, lit during the gap between words. Calculate its resistor so that it carries the same current as the red LED. For that you need this LED's forward voltage, which you measure yourself.
4. Write in your notebook: the measured current of each LED, the average current of the red LED over one full message (work it out from your duty cycle), and one paragraph on which part of your code is ESP32-specific and which part would survive a move to a different microcontroller.`,
  quiz: [
    {
      kind: 'circuit',
      q: 'A blue LED with V_f ≈ 3.0 V is put in place of the red one, keeping the 330 Ω resistor and a 3.3 V pin. What do you expect?',
      choices: [
        {
          t: 'It lights only dimly, because the 0.3 V left across the resistor drives under 1 mA',
          ok: true,
          why: "Only 0.3 V is left for the resistor, so (3.3 − 3.0) / 330 ≈ 0.9 mA. The real value also moves a lot with small changes in V_f or pin voltage. When you drive a high-V_f LED from 3.3 V, there's almost no headroom left to control the current.",
        },
        {
          t: 'It is brighter than the red one, because blue LEDs turn current into light more efficiently',
          why: 'Brightness follows current, so start there. Work out the voltage left across the resistor once the LED has taken its forward voltage.',
        },
        {
          t: 'It burns out, because a 3.0 V drop puts the LED close to the full supply voltage',
          why: "A high forward voltage makes the current smaller. It doesn't raise it. Damage comes from too much current, and here there's very little.",
        },
      ],
    },
    {
      kind: 'code',
      q: 'What does this configuration do on an original ESP32?',
      code: String.raw`gpio_config_t c = { .pin_bit_mask = GPIO_NUM_18, .mode = GPIO_MODE_OUTPUT };
gpio_config(&c);`,
      choices: [
        {
          t: 'It makes GPIO1 and GPIO4 outputs, because 18 is read as a bit mask',
          ok: true,
          why: 'The field is a mask with one bit per pin. The value 18 is binary 10010, which has bits 1 and 4 set, so those are the pins you get. GPIO1 is the console TX pin on most DevKits, so the log output may break as well.',
        },
        {
          t: 'It makes GPIO18 an output, because the driver accepts either a pin number or a mask',
          why: 'The driver has no way to tell the two apart, because 18 is a perfectly valid mask. It does what the bits say.',
        },
        {
          t: 'It fails to compile, because the types differ',
          why: "In C an enum value converts silently to a 64-bit integer, so the compiler has no objection. That's what makes this bug so common.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'You remove `gpio_config()` but keep writing `GPIO_OUT_W1TS_REG`. The register read-back shows bit 18 set, yet the pin measures near 0 V with the LED attached. Why?',
      choices: [
        {
          t: 'The latch bit changed, but the output driver that connects it to the pad was never enabled',
          ok: true,
          why: 'The latch, the output enable and the routing are three separate things, and you only wrote the latch. So the pin is high-impedance, and the LED and resistor pull it to ground.',
        },
        {
          t: 'Register writes from application code are ignored until a driver claims the peripheral',
          why: 'The write clearly happened, because the read-back shows it. Ask what else lies between that latch bit and the physical pad.',
        },
        {
          t: 'The LED load has dragged the pin low, because 4 mA is more than the pad can source',
          why: 'A few mA through a properly enabled output moves the level by a fraction of a volt at most. A reading near 0 V means something bigger is missing.',
        },
      ],
    },
    {
      kind: 'concept',
      q: 'What would happen if you replaced `vTaskDelay(pdMS_TO_TICKS(500))` with `vTaskDelay(pdMS_TO_TICKS(5))` on a default configuration with a 100 Hz tick?',
      choices: [
        {
          t: 'The delay becomes 0 ticks, so the loop never blocks and the watchdog eventually fires',
          ok: true,
          why: "At 100 Hz one tick is 10 ms. The conversion rounds 5 ms down to 0 ticks, and a delay of 0 doesn't block. For delays shorter than a tick you need a hardware timer or a higher tick rate.",
        },
        {
          t: 'The LED blinks with a 10 ms half-period, because a delay is rounded up to one whole tick',
          why: 'The conversion is an integer division, and integer division rounds towards zero.',
        },
        {
          t: 'The build fails, because the macro rejects a delay shorter than the configured tick period',
          why: 'The macro is plain arithmetic on constants. Nothing compares it with the tick rate at build time.',
        },
      ],
    },
    {
      kind: 'circuit',
      q: 'With the active-high circuit running, you measure 3.25 V on GPIO18 and 1.93 V on the LED anode. What is the LED current?',
      choices: [
        {
          t: 'About 4.0 mA',
          ok: true,
          why: 'The resistor has the difference of the two readings across it: (3.25 − 1.93) V / 330 Ω = 1.32 / 330 = 4.0 mA. Two voltage readings and a known resistor give you a current without breaking the circuit to insert a meter.',
        },
        {
          t: 'About 9.8 mA',
          why: "That's 3.25 V / 330 Ω, which ignores the voltage the LED keeps for itself.",
        },
        {
          t: 'About 5.8 mA',
          why: "That's 1.93 V / 330 Ω. But 1.93 V is the voltage across the LED. The resistor has a different voltage across it.",
        },
      ],
    },
    {
      kind: 'arch',
      q: 'Two tasks on different cores each control a different pin in GPIO0–31. Task A runs `REG_WRITE(GPIO_OUT_REG, REG_READ(GPIO_OUT_REG) | BIT(4))` while task B runs `gpio_set_level(18, 0)`. What can go wrong?',
      choices: [
        {
          t: 'Task A can write back a stale copy of the whole latch and switch pin 18 on again',
          ok: true,
          why: "Task A does a read-modify-write on the whole latch. If B's single clear write lands between A's read and A's write, A writes the old value back and the stale bit returns. If A used the W1TS register, the race would be gone.",
        },
        {
          t: 'Nothing can go wrong, because each task changes only its own bit',
          why: 'They mean to touch different bits, but one of them writes all 32 bits of the latch.',
        },
        {
          t: 'The bus faults, because two cores may not access one register at once',
          why: 'Both cores can access the same peripheral registers, and the bus puts the accesses one after another. The danger lies in the order they end up in.',
        },
      ],
    },
  ],
};

/* =====================================================================================
 * Project 2: Button input and debouncing
 * ===================================================================================== */
const P2_RAW = String.raw`#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_err.h"
#include "esp_log.h"

#define BTN_GPIO GPIO_NUM_19

static const char *TAG = "p2";

void app_main(void)
{
    const gpio_config_t btn_cfg = {
        .pin_bit_mask = 1ULL << BTN_GPIO,
        .mode         = GPIO_MODE_INPUT,
        .pull_up_en   = GPIO_PULLUP_ENABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_DISABLE,
    };
    ESP_ERROR_CHECK(gpio_config(&btn_cfg));

    int last = -1;
    while (1) {
        int level = gpio_get_level(BTN_GPIO);
        if (level != last) {
            ESP_LOGI(TAG, "level %d", level);
            last = level;
        }
        vTaskDelay(pdMS_TO_TICKS(10));
    }
}`;

const P2_COUNT = String.raw`#include <stdio.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_err.h"
#include "esp_log.h"

#define BTN_GPIO GPIO_NUM_19

static const char *TAG = "p2";
static volatile uint32_t s_edges;      /* written in the ISR, read in the task */

static void btn_isr(void *arg)
{
    (void)arg;
    s_edges++;                         /* nothing else: no logging, no delays */
}

void app_main(void)
{
    const gpio_config_t btn_cfg = {
        .pin_bit_mask = 1ULL << BTN_GPIO,
        .mode         = GPIO_MODE_INPUT,
        .pull_up_en   = GPIO_PULLUP_ENABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_ANYEDGE,
    };
    ESP_ERROR_CHECK(gpio_config(&btn_cfg));
    ESP_ERROR_CHECK(gpio_install_isr_service(0));
    ESP_ERROR_CHECK(gpio_isr_handler_add(BTN_GPIO, btn_isr, NULL));

    uint32_t last = 0;
    while (1) {
        uint32_t now = s_edges;
        if (now != last) {
            ESP_LOGI(TAG, "+%u edges (total %u)", (unsigned)(now - last), (unsigned)now);
            last = now;
        }
        vTaskDelay(pdMS_TO_TICKS(500));
    }
}`;

const P2_POLL = String.raw`#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_err.h"
#include "esp_log.h"

#define LED_GPIO      GPIO_NUM_18
#define BTN_GPIO      GPIO_NUM_19
#define POLL_MS       10
#define STABLE_POLLS  3            /* 3 equal samples in a row = 30 ms of agreement */

static const char *TAG = "p2";

void app_main(void)
{
    const gpio_config_t led_cfg = {
        .pin_bit_mask = 1ULL << LED_GPIO,
        .mode         = GPIO_MODE_OUTPUT,
    };
    ESP_ERROR_CHECK(gpio_config(&led_cfg));

    const gpio_config_t btn_cfg = {
        .pin_bit_mask = 1ULL << BTN_GPIO,
        .mode         = GPIO_MODE_INPUT,
        .pull_up_en   = GPIO_PULLUP_ENABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_DISABLE,
    };
    ESP_ERROR_CHECK(gpio_config(&btn_cfg));

    int stable = 1;        /* debounced level; 1 = released (pull-up) */
    int candidate = 1;     /* most recent raw level                   */
    int count = 0;         /* how many polls in a row it has held     */
    int presses = 0;
    int led = 0;

    while (1) {
        int raw = gpio_get_level(BTN_GPIO);
        if (raw != candidate) {
            candidate = raw;
            count = 0;
        } else if (count < STABLE_POLLS) {
            count++;
        }
        if (count == STABLE_POLLS && candidate != stable) {
            stable = candidate;
            if (stable == 0) {                       /* a debounced press */
                presses++;
                led = !led;
                gpio_set_level(LED_GPIO, led);
                ESP_LOGI(TAG, "press %d", presses);
            }
        }
        vTaskDelay(pdMS_TO_TICKS(POLL_MS));
    }
}`;

const P2_FINAL = String.raw`#include <stdio.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "driver/gpio.h"
#include "esp_err.h"
#include "esp_log.h"
#include "esp_timer.h"

#define LED_GPIO     GPIO_NUM_18
#define BTN_GPIO     GPIO_NUM_19
#define DEBOUNCE_MS  30

static const char *TAG = "p2";
static QueueHandle_t s_edge_q;

static void btn_isr(void *arg)
{
    (void)arg;
    int64_t t_us = esp_timer_get_time();
    BaseType_t woken = pdFALSE;
    xQueueSendFromISR(s_edge_q, &t_us, &woken);
    if (woken == pdTRUE) {
        portYIELD_FROM_ISR();
    }
}

static void button_task(void *arg)
{
    (void)arg;
    int stable = 1, led = 0, presses = 0;
    int64_t first_us, t_us;

    while (1) {
        /* 1. Sleep, using no CPU, until the first edge arrives. */
        xQueueReceive(s_edge_q, &first_us, portMAX_DELAY);
        int edges = 1;
        t_us = first_us;

        /* 2. Keep absorbing edges until the line has been quiet for DEBOUNCE_MS. */
        while (xQueueReceive(s_edge_q, &t_us, pdMS_TO_TICKS(DEBOUNCE_MS)) == pdTRUE) {
            edges++;
        }

        /* 3. Only now look at the level: this is the settled state. */
        int level = gpio_get_level(BTN_GPIO);
        if (level != stable) {
            stable = level;
            if (level == 0) {
                presses++;
                led = !led;
                gpio_set_level(LED_GPIO, led);
            }
            ESP_LOGI(TAG, "%s: %d edge(s) over %d us, presses=%d",
                     level ? "released" : "pressed", edges, (int)(t_us - first_us), presses);
        }
    }
}

void app_main(void)
{
    s_edge_q = xQueueCreate(32, sizeof(int64_t));
    configASSERT(s_edge_q != NULL);

    const gpio_config_t led_cfg = {
        .pin_bit_mask = 1ULL << LED_GPIO,
        .mode         = GPIO_MODE_OUTPUT,
    };
    ESP_ERROR_CHECK(gpio_config(&led_cfg));

    const gpio_config_t btn_cfg = {
        .pin_bit_mask = 1ULL << BTN_GPIO,
        .mode         = GPIO_MODE_INPUT,
        .pull_up_en   = GPIO_PULLUP_ENABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_ANYEDGE,
    };
    ESP_ERROR_CHECK(gpio_config(&btn_cfg));

    xTaskCreate(button_task, "button", 4096, NULL, 5, NULL);

    ESP_ERROR_CHECK(gpio_install_isr_service(0));
    ESP_ERROR_CHECK(gpio_isr_handler_add(BTN_GPIO, btn_isr, NULL));
}`;

const P2_FIG =
  sch.open(
    540,
    250,
    'Schematic: push-button from GPIO19 to ground with the internal pull-up, optional series resistor and capacitor',
  ) +
  sch.box(20, 30, 130, 190, 'ESP32 DevKit', [
    [110, 'GPIO19'],
    [200, 'GND'],
  ]) +
  sch.rail(210, 50, '3V3 (inside the chip)') +
  sch.wire('210,50 210,55') +
  `<g stroke-dasharray="4 3">` +
  sch.resV(210, 55, '', 12) +
  `</g>` +
  sch.txt(222, 78, 'internal pull-up', 'start', 'font-size="10"') +
  sch.txt(222, 90, 'enabled in software', 'start', 'font-size="10"') +
  sch.wire('210,105 210,110') +
  sch.dot(210, 110) +
  sch.wire('162,110 300,110', 'stroke="var(--sig2)"') +
  sch.dot(300, 110) +
  sch.sw(300, 110, 'SW1') +
  `<g stroke-dasharray="4 3">` +
  sch.resV(300, 150, '', 12) +
  `</g>` +
  sch.txt(288, 166, 'R2 1 kΩ', 'end', 'font-size="10"') +
  sch.txt(288, 178, '(optional;', 'end', 'font-size="10"') +
  sch.txt(288, 190, 'else a wire)', 'end', 'font-size="10"') +
  sch.wire('300,110 390,110', 'stroke="var(--sig2)" stroke-dasharray="4 3"') +
  `<g stroke-dasharray="4 3">` +
  sch.capV(390, 110, 90, 'C1 100 nF') +
  `</g>` +
  sch.txt(403, 172, '(optional, step 6)', 'start', 'font-size="10"') +
  sch.wire('162,200 390,200') +
  sch.dot(300, 200) +
  sch.gnd(300, 200) +
  sch.close;

const p2: Lab = {
  id: 'esp-p2',
  title: 'Project 2: Button input and debouncing',
  kind: 'Project',
  minutes: 150,
  summary:
    "You'll read a push-button three ways: raw, polled with a debounce filter, and by interrupt with a queue. Before you remove the contact bounces, you'll count them yourself.",
  skills: ['esp-pa-debounce', 'esp-pa-isr-queue'],
  objectives: [
    'Explain why an unconnected input reads random values, and how a pull-up resistor gives it a defined level.',
    'See contact bounce on your own button and count it.',
    'Write a polling debounce filter and say how long it takes to respond.',
    'Write an interrupt-driven design in which the ISR only queues an event and a task does the work.',
    'List what you may and may not do inside an interrupt handler, and say why.',
    'Decide between polling and interrupts for a given requirement.',
  ],
  hardware: [
    'The ESP32 DevKit, breadboard and LED circuit from project 1 (LED and 330 Ω on GPIO18).',
    '1 × 6 mm tactile push-button (4 pins; the two pins on each long side are joined internally).',
    '2 jumper wires.',
    'Optional, step 6: 1 × 100 nF ceramic capacitor (marked 104) and 1 × 1 kΩ resistor. With the internal pull-up (typically 45 kΩ, ESP32 datasheet Table 5-3) this gives a time constant of 45 kΩ × 100 nF = 4.5 ms, the same order as the bounce.',
    'Multimeter. A logic analyser is useful but not required.',
  ],
  software: [
    'ESP-IDF v6.1 and the project skeleton from project 1 (copy the directory, rename the project to `p2_button`).',
  ],
  background: [
    `## Why a switch on its own isn't a logic signal

A push-button is two pieces of metal. When it's pressed, it connects two wires. When it's released, it connects nothing, and "nothing" is the problem.

A CMOS input draws almost no current. So a pin with nothing connected to it sits at whatever voltage stray charge and nearby signals happen to leave on it. It may read 0, it may read 1, or it may follow your hand as you wave it past the board. We call that a **floating** input.

A **pull-up resistor** fixes the released level by connecting the pin weakly to 3.3 V. The button, when pressed, connects the pin strongly to ground, and the strong connection wins. So released, the pin reads 1. Pressed, it reads 0, and a small current flows through the resistor.

This is "active-low" wiring, the same idea you met with the LED in project 1. It's the usual choice because the ESP32 has an internal pull-up on most pins that you can enable in software. According to Table 5-3 of the ESP32 datasheet it's typically 45 kΩ, with a wide tolerance. That's weak, but it's enough for a short wire.

## Why one press looks like several: contacts bounce

When the metal contacts meet, they hit, rebound and hit again several times before they come to rest. Electrically, that's a burst of edges. It lasts somewhere between a fraction of a millisecond and several milliseconds, and sometimes longer on worn or large switches.

A microcontroller can react in microseconds, so it sees every one of those edges. Code that counts "presses" by counting falling edges will count one physical press as several.

**Debouncing** means deciding the button's state only once the input has stopped changing. There are two families of method:

- **Sample slowly and require agreement** (polling). You read the pin every 5 to 10 ms, and accept a new state after N equal readings.
- **React to an edge, then wait for quiet** (interrupt). The first edge wakes you. You ignore further edges until none has arrived for a set time, and then you read the level.

Either one can also be helped by an RC filter in hardware. You'll build all three in this project.`,
    {
      t: 'callout',
      kind: 'decision',
      md: `**Polling or interrupts?** Polling is simple and bounded, and it's the easier one to reason about. A 10 ms poll is also far faster than a finger. Its cost is a wake-up every 10 ms forever, which matters on a battery.

An interrupt costs nothing while the button is idle, and it can wake the chip from sleep. What it brings with it is concurrency: code that can run between any two instructions of your program.

My recommendation: use polling unless you need low idle power, wake-from-sleep, or a timestamp more precise than the poll period.`,
    },
    `## What you can't do inside an interrupt handler

An **ISR** (interrupt service routine, the handler function) runs while the task it interrupted is frozen mid-instruction. So it has to be short, and it must not block.

In ESP-IDF that rules out quite a lot: no \`ESP_LOGx\`/\`printf\`, no \`vTaskDelay\`, no mutexes, and no FreeRTOS call whose name doesn't end in \`FromISR\`.

The standard pattern follows from those limits. The ISR records the minimum (a timestamp, a pin number), hands it to a task through a queue, and returns. The task does the slow work.

${PORTING}`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption: 'The wiring for the button. The LED from project 1 stays where it was, on GPIO18.',
      text: String.raw`
From                         To                      Why
---------------------------  ----------------------  ---------------------------------------
DevKit GPIO19 (D19)          SW1, pin on side A      input; internal pull-up holds it high
SW1, pin on side B           DevKit GND              pressing connects GPIO19 to ground
(project 1) GPIO18 -> 330R -> LED -> GND             unchanged

Tactile switch: place it across the centre gap of the breadboard. The pins on the same
side of the gap as each other are the two contacts; use one pin from each side of the gap.
Check with the multimeter's continuity range: no beep released, beep when pressed.

Optional (step 6):  C1 100 nF from GPIO19 to GND, and R2 1 kohm between SW1 side B and GND
                    (in place of the direct wire in the second row of the table).
`,
    },
    {
      t: 'figure',
      svg: P2_FIG,
      caption:
        'When the button is released, the internal pull-up holds GPIO19 at 3.3 V. When it is pressed, SW1 pulls the pin to ground. C1 and R2 (dashed) are the optional hardware filter from step 6. Without R2, SW1 goes straight to GND.',
    },
    {
      t: 'widget',
      name: 'breadboard',
      props: { challenge: 'button-pullup' },
      caption:
        'Build the button and pull-up in simulation first. Here the pull-up is an external resistor, so that you can see it.',
    },
    {
      t: 'widget',
      name: 'gpio-electrical',
      caption:
        'Set the pin to input, then switch between floating, pull-up and pull-down to see what gives the pin a defined level.',
    },
  ],
  steps: [
    {
      title: 'Check the switch with a meter, then wire it',
      blocks: [
        `A tactile switch has four pins, and it's not obvious which ones the button connects. So before the switch goes near the board, put the multimeter on continuity and find out: which pin pairs are joined permanently, and which pair closes when you press? Then wire it as the table says.`,
        {
          t: 'predict',
          q: 'With the internal pull-up enabled and the button wired from GPIO19 to GND, what does `gpio_get_level(19)` return while you are **not** touching the button?',
          choices: [
            {
              t: '1',
              ok: true,
              why: 'While the button is released, the only thing connected to the pin is the pull-up to 3.3 V, so it reads high. Pressed reads 0. That is inverted relative to "pressed = true", and your code must say so in one clear place.',
            },
            {
              t: '0',
              why: 'The pin would be low only if something connected it to ground. While the button is released, the switch is an open circuit.',
            },
            {
              t: 'It varies from one read to the next',
              why: 'It would vary if there were no pull resistor at all. Here the pull-up gives the pin a defined path to 3.3 V.',
            },
          ],
          reveal:
            'Active-low inputs are normal, so get used to them. A habit that helps: as soon as you leave the driver layer, name variables for what they mean (`pressed`) and not for the voltage (`level`).',
        },
      ],
    },
    {
      title: 'Read the raw level',
      blocks: [
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P2_RAW,
          caption: 'main/main.c, version 1: log every change seen at a 10 ms poll',
        },
        `Flash and monitor. **You should see** \`level 1\` at start, \`level 0\` when you press and \`level 1\` when you release.

Press 20 times and check that you get 40 lines. Most buttons give exactly 40 here, because a 10 ms poll rarely lands inside a bounce burst. Don't conclude from that that the button is clean. The poll is too slow to see the bounce, and the next step looks properly.

**Measure.** Set the meter to DC volts and measure from GPIO19 to GND. You should see about 3.3 V released and about 0 V pressed.

Now let's see the floating input from the background section for real. Change \`GPIO_PULLUP_ENABLE\` to \`GPIO_PULLUP_DISABLE\`, flash, and release the button. Touch the insulation of the GPIO19 jumper, or bring your hand near it. **You should see** the level change with nothing pressed. Put the pull-up back before you go on.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise A.** This version never detects the button reliably. The wiring is correct (continuity checked), but with the button released the multimeter shows a small, drifting voltage on GPIO19 instead of 3.3 V. Why?`,
          code: String.raw`const gpio_config_t btn_cfg = {
    .pin_bit_mask = BTN_GPIO,              /* BTN_GPIO is GPIO_NUM_19 */
    .mode         = GPIO_MODE_INPUT,
    .pull_up_en   = GPIO_PULLUP_ENABLE,
};
ESP_ERROR_CHECK(gpio_config(&btn_cfg));`,
          hints: [
            'A drifting voltage on a released pin means nothing is pulling it up. Was the pull-up really applied to GPIO19, or to some other pin?',
            'You saw this bug in the project 1 walkthrough. Write 19 in binary. Which bits are set?',
          ],
          answer: {
            type: 'text',
            accept: ['mask', '1ULL', '<<', 'shift', 'bit ?mask'],
            nudge: 'Look at what kind of value pin_bit_mask expects.',
          },
          solution: `\`pin_bit_mask\` is a mask, and 19 is binary 10011. So this code configures GPIO0, GPIO1 and GPIO4 as inputs with pull-ups, and leaves GPIO19 untouched.

GPIO19 therefore has no pull-up. When the button is released it floats, and it reads whatever stray charge leaves on it. That's the small drifting voltage on the meter. The fix is \`1ULL << BTN_GPIO\`.

Look at the side effects too. GPIO0 is a strapping pin, and GPIO1 is the console's TX pin. Reconfiguring TX as an input can silence the log, which makes this bug look like a crash.`,
        },
      ],
    },
    {
      title: 'Count the bounces',
      blocks: [
        `To see bounce, you need something faster than a 10 ms poll. So let the hardware watch the pin for you: enable an interrupt on **any edge**, and count how many times it fires.`,
        {
          t: 'predict',
          q: 'You press and release the button once, firmly. An ideal switch produces exactly 2 edges. What do you expect the counter to show for a real one?',
          reveal: `Typically you'll get more than 2, and a different number each time: 2, 4, 7, 3… Some presses are clean.

How long the bounce lasts depends on the switch. Small tactile switches often bounce for well under a millisecond, and larger or older switches bounce for longer. The number also depends on how you press.

Record ten presses in your notebook. That record is your evidence when you choose a debounce time later.`,
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P2_COUNT,
          caption: 'main/main.c, version 2: count the edges in an ISR',
        },
        `**You should see** a line such as \`+5 edges (total 23)\` for every half second in which something happened. Try pressing slowly, quickly, and at an angle.

What if you never see more than 2 per press-and-release? Then either your switch is unusually clean, or the edges are faster than the pin can follow. Try a different switch, or tap two bare jumper wires together as a very bouncy "switch".`,
        {
          t: 'callout',
          kind: 'note',
          md: `The ISR does \`s_edges++\` and the task reads the same variable. That's safe here for two reasons only: the task never writes the variable, and a 32-bit read is a single instruction on this CPU. The moment both sides modify a variable, you need a critical section or a queue.

Notice the \`volatile\` keyword too. It tells the compiler that the value can change behind its back. It does **not** make an operation atomic.`,
        },
      ],
    },
    {
      title: 'Debounce by polling',
      blocks: [
        `You've seen the bounce. Now build the first real solution to it: sample every 10 ms, and accept a new state only after three equal samples.

Keep the LED in the circuit. Each debounced press toggles it, so a double-count shows up as "the press did nothing" (two toggles put the LED back where it was).

Try to write the filter yourself first. You need three variables: the accepted state, the candidate state and a counter.`,
        {
          t: 'widget',
          name: 'state-machine',
          props: { machine: 'debounce' },
          caption: 'Step through a debounce state machine by hand before you read the C version.',
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P2_POLL,
          caption: 'main/main.c, version 3: polling with a counting filter',
        },
        `**You should see** exactly one \`press N\` line and one LED toggle per press, for 50 presses in a row.

If you get that, work out the response time. A press is accepted between 30 and 40 ms after contact, and nobody can feel a delay that short.`,
        {
          t: 'exercise',
          prompt:
            'With `POLL_MS = 10` and `STABLE_POLLS = 3`, a noise spike pulls the line low for 12 ms. Can it be accepted as a press? Answer yes or no and explain.',
          hints: [
            'What exactly does the filter have to see before it accepts a new state?',
            'The polls are 10 ms apart. How many of them in a row can fall inside a 12 ms window?',
          ],
          answer: {
            type: 'text',
            accept: ['^\\s*no'],
            nudge: 'Count the polls that can land inside 12 ms and compare with what the filter needs.',
          },
          solution: `**No.** The polls are 10 ms apart, so at most two of them can fall inside a 12 ms low pulse.

Follow the filter through those samples. The first low sample changes the candidate and sets the count to 0. The second raises the count to 1. The next sample is high again, which resets the candidate. The count never reaches 3.

To be accepted, a pulse must be low at four consecutive sampling instants, which means it has to last more than 30 ms.`,
        },
      ],
    },
    {
      title: 'Debounce with an interrupt and a queue',
      blocks: [
        `The polling version works, but look at what it costs: the task wakes 100 times a second for a button that's pressed a few times an hour. The interrupt design sleeps until an edge arrives.

Here's the plan. The ISR puts a timestamp in a queue. A task blocks on that queue with no timeout, so it uses no CPU while it waits.

When the first edge arrives, the task keeps receiving, now with a 30 ms timeout. Each bounce edge that arrives restarts that wait. When a receive finally times out, the line has been quiet for 30 ms, and the task reads the settled level.`,
        {
          t: 'predict',
          q: 'The ISR sends to a queue of 32 entries. Suppose a faulty switch produces 100 edges in 2 ms. What happens to edges 33 to 100?',
          choices: [
            {
              t: 'The send fails at once and those timestamps are dropped; the design tolerates it',
              ok: true,
              why: "A full queue can't make an ISR wait, so the call fails immediately. That's fine here. The task drains the queue, waits for quiet and then reads the level, and the level is the only thing that decides the state.",
            },
            {
              t: 'The ISR waits inside `xQueueSendFromISR` until the task has made room in the queue',
              why: "An ISR can't block, because there's no task context to suspend. That's why the FromISR variants exist, and why they return at once.",
            },
            {
              t: 'The queue grows to hold them, because FreeRTOS allocates extra storage on demand',
              why: 'A FreeRTOS queue has the fixed length you gave it at creation. Its storage is allocated once.',
            },
          ],
          reveal:
            'When you design a path from an ISR to a task, make sure that losing an event under overload degrades gracefully. Here the level read after the quiet period is the source of truth, and the queue is only a wake-up signal.',
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P2_FINAL,
          caption: 'main/main.c, version 4: interrupt, queue and wait-for-quiet debounce',
        },
        `**You should see** lines such as \`pressed: 4 edge(s) over 380 us, presses=7\` and \`released: 2 edge(s) over 95 us, presses=7\`. The edge count and the duration are your switch's bounce, and now you've measured it where before you could only assume it. You should also get one LED toggle per press, for 50 presses in a row.

Compare this with the polling version: between presses, this task uses no CPU time at all.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise B.** To "see what the ISR is doing", someone adds a log line to it. On the first press the board prints a backtrace and reboots. Why?`,
          code: String.raw`static void btn_isr(void *arg)
{
    int64_t t_us = esp_timer_get_time();
    ESP_LOGI(TAG, "edge at %lld", (long long)t_us);     /* added for debugging */
    xQueueSendFromISR(s_edge_q, &t_us, NULL);
}`,
          hints: [
            'Suppose another task is in the middle of printing. What does a log call have to do before it can print?',
            "If a lock is held by someone else, a task waits for it. What is it that an ISR can't do?",
          ],
          solution: `\`ESP_LOGI\` formats text and writes it to the console through the C library's stdio, and stdio protects the output stream with a lock. Taking a lock may mean blocking until it's free, and an ISR can't block: there's no task to suspend.

ESP-IDF doesn't let that go quietly. Its C-library lock code (\`components/esp_libc/src/locks.c\` in v6.1) calls \`abort()\` when that lock is requested from interrupt context. That's the backtrace and reboot. Formatting also takes far too long, and far too much stack, for interrupt context.

So how do you debug an ISR? You have three options:

- Record into a variable or a queue and print from a task, as the final program does with the timestamps.
- Toggle a spare GPIO and watch it on a logic analyser.
- Use \`ESP_EARLY_LOGI\`/\`ESP_DRAM_LOGE\`, which exist for this purpose. Read their documentation for the restrictions.`,
        },
      ],
    },
    {
      title: 'Optional: filter in hardware with an RC',
      blocks: [
        {
          t: 'widget',
          name: 'rc-circuit',
          props: { r: 47000, c: 1e-7, mode: 'debounce' },
          caption:
            'This shows a bouncing switch passed through an RC filter. Change R and C, and watch when the filtered line crosses the logic threshold.',
        },
        `You can also take the bounce out before it reaches the pin. Add C1 (100 nF) from GPIO19 to GND.

Start with the release. The capacitor has to charge through the pull-up, and that takes time. With the typical 45 kΩ pull-up, the time constant is τ = R·C = 45 kΩ × 100 nF = 4.5 ms. A bounce much shorter than that can't move the voltage far, so short bounces no longer reach the logic threshold.

Now the press. The switch shorts the charged capacitor directly. That works, but the discharge current is limited only by the contact resistance. Adding R2 (1 kΩ) in series with the switch limits it to 3.3 mA, and gives a controlled fall with τ = 1 kΩ × 100 nF = 0.1 ms.

R2 has a side effect that we need to check. With the button pressed, R2 and the pull-up form a voltage divider, so the pin doesn't go all the way to 0 V. It goes to 3.3 V × 1 / (45 + 1) ≈ 72 mV. That's far below the 0.25 × VDD (0.8 V) that the datasheet guarantees to read as 0, so the pressed level is still a solid low.

Re-flash **version 2** (the edge counter). **You should see** the edge counts per press drop, typically to exactly 2.`,
        {
          t: 'callout',
          kind: 'warn',
          md: `An RC filter turns fast edges into slow ramps, and a slow ramp brings a problem of its own. A digital input that spends a long time near its threshold can produce several transitions by itself, unless it has **hysteresis** (a Schmitt trigger, which uses a higher threshold for rising than for falling).

Check whether your chip's pins have hysteresis, and whether it has to be enabled. Look in the datasheet's DC characteristics and the IO_MUX chapter.

This is why hardware filtering is normally used **together with** software debounce, and doesn't replace it.`,
        },
      ],
    },
    {
      title: 'Diagnose two more broken variants',
      blocks: [
        {
          t: 'exercise',
          prompt: `**Debugging exercise C.** The polling version is changed to sample faster, "for a snappier button". After flashing, presses are still detected but the monitor shows \`task_wdt: Task watchdog got triggered\` naming an idle task, and the debounce seems to have stopped working (double toggles). The only change is below. Explain both symptoms.`,
          code: String.raw`#define POLL_MS       2
#define STABLE_POLLS  3`,
          hints: [
            'How long is one tick in a default ESP-IDF configuration?',
            '`pdMS_TO_TICKS(2)` is integer arithmetic. What does 2 ms come to in whole ticks?',
          ],
          solution: `The default tick rate is 100 Hz, so one tick is 10 ms, and \`pdMS_TO_TICKS(2)\` works out to **0**. \`vTaskDelay(0)\` doesn't block, so the loop spins at full speed. Both symptoms come from that.

The watchdog fires because the idle task is starved, the same way as in project 1.

The debounce stops working because three "consecutive polls" now span a few microseconds. That's far shorter than a bounce, so the filter passes every bounce.

You have three ways to fix it:

- Keep the poll at one tick or more.
- Express the stable time in milliseconds using \`esp_timer_get_time()\`, and stop counting polls.
- Raise the tick rate in menuconfig, and accept more scheduler overhead.

You can also make the compiler catch it. A guard such as \`_Static_assert(pdMS_TO_TICKS(POLL_MS) > 0, "poll shorter than a tick")\` turns the mistake into a build error.`,
        },
        {
          t: 'exercise',
          prompt: `**Debugging exercise D.** In version 4, someone moves the two ISR-installation lines to the top of \`app_main\`, before \`xQueueCreate\`. The board usually works, but occasionally crashes at power-up when the button happens to be held. Why?`,
          hints: [
            'What value does `s_edge_q` hold before `xQueueCreate` returns?',
            'How soon after the handler is added can the first interrupt fire?',
          ],
          solution: `An interrupt can fire the instant the handler is added. Suppose an edge arrives before \`xQueueCreate\` has run. The ISR then calls \`xQueueSendFromISR\` with a NULL handle. FreeRTOS asserts on it (or, with assertions disabled, dereferences it), and the chip aborts. A held button at power-up is exactly the case that produces an early edge.

The rule is general: **create everything an ISR uses before you enable the interrupt**. The final program follows it. It creates the queue first, then the task, and installs the handler last.`,
        },
      ],
    },
  ],
  walkthrough: [
    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      code: P2_FINAL,
      caption: 'Version 4 again, with a note on each part',
      explain: [
        {
          lines: at(P2_FINAL, 'static void btn_isr', /^}$/),
          md: "This handler runs in interrupt context. It isn't called by the hardware directly: the GPIO driver's shared ISR calls it. That shared ISR reads the GPIO interrupt status register, finds which pins are pending, clears their status bits through the write-1-to-clear register, and then calls each registered handler.",
        },
        {
          lines: at(P2_FINAL, 'esp_timer_get_time'),
          md: '`esp_timer_get_time()` returns the number of microseconds since boot, taken from a 64-bit hardware timer. It is safe to call from an ISR.',
        },
        {
          lines: at(P2_FINAL, 'xQueueSendFromISR'),
          md: "This copies the 8-byte timestamp into the queue's storage. If doing so makes a higher-priority task ready to run, `woken` is set.",
        },
        {
          lines: at(P2_FINAL, 'if (woken', /^ {4}}$/),
          md: 'This asks for a context switch on the way out of the interrupt, so `button_task` runs immediately and does not wait for the next tick. Without it, the response is delayed by up to one tick (10 ms).',
        },
        {
          lines: at(P2_FINAL, 'portMAX_DELAY'),
          md: "`portMAX_DELAY` means block indefinitely. While it waits, the task sits on the queue's wait list and uses no CPU time.",
        },
        {
          lines: at(P2_FINAL, 'pdMS_TO_TICKS(DEBOUNCE_MS)', /^ {8}}$/),
          md: 'This is the wait-for-quiet loop. Each edge it receives restarts the 30 ms wait. `pdMS_TO_TICKS(30)` is 3 ticks, so the actual quiet period is between 20 and 30 ms, depending on where in a tick the last edge fell.',
        },
        {
          lines: at(P2_FINAL, 'int level = gpio_get_level'),
          md: "This reads bit 19 of `GPIO_IN_REG` (pins 32 and above are in a second register). It is the debounced value, because the line hasn't moved for at least 20 ms.",
        },
        {
          lines: at(P2_FINAL, 'GPIO_INTR_ANYEDGE'),
          md: "`GPIO_INTR_ANYEDGE` sets the interrupt-type field of GPIO19's pin register so that both rising and falling edges set the pin's bit in the interrupt status register.",
        },
        {
          lines: at(P2_FINAL, 'xTaskCreate'),
          md: 'In ESP-IDF the stack depth is given in **bytes**. 4096 leaves room for the log formatting. Priority 5 is above `main` (1), so the button is handled promptly.',
        },
        {
          lines: at(P2_FINAL, 'gpio_install_isr_service'),
          md: "This allocates one CPU interrupt for the whole GPIO peripheral and attaches the driver's dispatcher to it. The argument is a set of interrupt allocation flags, and 0 is the default.",
        },
        {
          lines: at(P2_FINAL, 'gpio_isr_handler_add'),
          md: "This registers the handler in the dispatcher's table and enables the interrupt for this pin. It comes last on purpose, as debugging exercise D showed.",
        },
      ],
    },
    `**About \`IRAM_ATTR\`.** In other people's code you'll see ISRs marked \`IRAM_ATTR\`, so it's worth knowing what it does. It places the function in internal RAM, so that it can run while the flash cache is disabled (which happens during flash writes).

It's required when the interrupt is allocated with the \`ESP_INTR_FLAG_IRAM\` flag, and then everything the handler calls and reads must be in RAM too. With the default flags used here, the interrupt is postponed during flash operations, and the handler may live in flash.`,
  ],
  testing: [
    `Work through these checks in order. Each one says how to make the observation and what you should see.

| Check | How | You should see |
|---|---|---|
| Idle level | DC volts GPIO19 to GND, released | about 3.3 V |
| Pressed level | Same, button held | close to 0 V (about 70 mV with R2 fitted) |
| Pull-up current | Multimeter on a mA/µA range **in place of** the button (probes on GPIO19 and GND) | some tens of µA; from it, compute the pull-up resistance as 3.3 V / I and compare with the datasheet |
| Bounce exists | Version 2, ten presses | at least some presses reporting more than 2 edges |
| Polling debounce | Version 3, 50 presses | \`press 50\` on the 50th; LED toggles each time |
| Interrupt debounce | Version 4, 50 presses | \`presses=50\`; edge counts vary, press count does not |
| Held button | Hold for 5 s | exactly one press event, one release event |
| Fast double tap | Two taps as fast as you can | two presses (if not, your debounce time is too long for your fingers; measure the gap from the log) |

**If you have a logic analyser:** put channel 0 on GPIO19 and channel 1 on GPIO18 (the LED). Trigger on a falling edge of channel 0, and sample at 1 MHz or more.

You should see the bounce burst on channel 0 and then, 20 to 30 ms after its last edge, a single transition on channel 1. Measure that delay with the cursors and compare it with \`DEBOUNCE_MS\` and the tick period.`,
  ],
  troubleshooting: [
    {
      symptom: 'The level changes when nothing is pressed, or when you move your hand',
      cause:
        "The input is floating. Either the pull-up isn't enabled, or the configuration was applied to a different pin (the mask bug).",
      fix: 'Check `pull_up_en`, and check that `pin_bit_mask` is `1ULL << pin`. Then measure the released pin. It must be near 3.3 V.',
    },
    {
      symptom: 'The pin always reads 0',
      cause: 'The switch is in the breadboard rotated by 90°, so the permanently joined pins bridge GPIO19 to GND.',
      fix: 'Take the switch out and test it for continuity. When you put it back, use one pin from each side of the breadboard gap.',
    },
    {
      symptom: 'The pin always reads 1, and the meter shows 3.3 V even when the button is pressed',
      cause: 'The switch is wired to two pins that are the same contact, or the ground jumper is in the wrong row.',
      fix: 'Hold the button down and test for continuity from GPIO19 to GND. The meter must beep.',
    },
    {
      symptom: 'One press toggles the LED twice, or not at all',
      cause:
        'Bounce is getting through. Either the debounce time is shorter than the bounce, or the delay works out to 0 ticks.',
      fix: "Print the edge durations from version 4 and set the debounce time above the longest one. Check that `pdMS_TO_TICKS()` doesn't come to 0.",
    },
    {
      symptom: 'The board crashes with a backtrace on the first press',
      cause: 'There is a blocking or logging call inside the ISR, or the queue is still NULL when the ISR runs.',
      fix: 'Keep only `...FromISR` calls in the handler, and create the queue before you add the handler.',
    },
    {
      symptom: '`gpio_install_isr_service` returns an error about an invalid state',
      cause: 'The service was installed twice (for example, another component installed it too).',
      fix: 'Install it once at start-up. If a library you use installs it as well, treat the "already installed" result as acceptable.',
    },
    {
      symptom: 'The interrupt never fires on a pin in GPIO34 to 39',
      cause: 'On the original ESP32 those pins have no internal pull resistors, so the pin floats or stays low.',
      fix: 'Add an external 10 kΩ pull-up to 3.3 V, or use a pin that has internal pulls.',
    },
    {
      symptom: 'In the interrupt version, presses are detected up to 10 ms late',
      cause: "The ISR doesn't ask for a context switch, so the task only runs at the next tick.",
      fix: "Pass a `BaseType_t` to `xQueueSendFromISR`, and call `portYIELD_FROM_ISR()` when it's set.",
    },
  ],
  challenge: `**Short press, long press, double press.** This one is yours to work out, and no solution is given.

Extend version 4 so that the button produces three distinct events:

- a short press (under 400 ms),
- a long press (held 1 s or more, reported *while still held*, at the 1 s mark),
- a double press (two short presses with under 300 ms between them).

Show each one differently on the LED.

There are four requirements. The ISR stays as it is. All timing uses the timestamps and queue timeouts, with no polling loop. A long press must not also produce a short press on release. A double press must not also produce two short presses.

Before you write any code, draw the state machine on paper with every state, event and timeout. Then, in your notebook, state what supporting double presses costs you: how long after a single short press must the system wait before it can report it, and why can't that wait be avoided?`,
  quiz: [
    {
      kind: 'circuit',
      q: 'The button is rewired from GPIO19 to **3V3** instead of to GND, with the internal pull-up still enabled. What does the firmware see?',
      choices: [
        {
          t: 'The pin reads 1 whether or not the button is pressed',
          ok: true,
          why: "When the button is released, the pull-up holds the pin high. When it's pressed, the switch connects it to 3.3 V as well. There's no state in which anything pulls it low. A button wired to 3V3 needs a pull-down.",
        },
        {
          t: 'The logic is simply inverted: pressed reads 1 and released reads 0',
          why: 'For released to read 0, something has to pull the pin to ground while the switch is open. With a pull-up, nothing does.',
        },
        {
          t: 'Pressing the button shorts the 3.3 V supply',
          why: 'A short needs a path from 3.3 V to ground. Pressing connects 3.3 V to a pin that is already pulled to 3.3 V, so no current flows.',
        },
      ],
    },
    {
      kind: 'code',
      q: 'In the polling filter, `STABLE_POLLS` is 3 and the poll period is 10 ms. A user reports that very quick taps are sometimes missed. Which change addresses that without letting bounce through, given that the measured bounce never exceeds 2 ms?',
      choices: [
        {
          t: 'Reduce `STABLE_POLLS` to 2 and keep the 10 ms poll period',
          ok: true,
          why: 'The filter then needs three agreeing samples that span 20 ms. That is still far longer than a 2 ms bounce burst, and the shortest press it can accept drops from just over 30 ms to just over 20 ms.',
        },
        {
          t: 'Reduce the poll period to 1 ms and keep `STABLE_POLLS` at 3',
          why: 'With a 10 ms tick, a 1 ms delay becomes 0 ticks. The loop no longer blocks, and three samples span microseconds, which is shorter than a bounce.',
        },
        {
          t: 'Increase `STABLE_POLLS` to 6 and keep the 10 ms poll period',
          why: 'That makes the filter demand a longer steady press, so it rejects quick taps more often than before.',
        },
      ],
    },
    {
      kind: 'concept',
      q: 'Why does the ISR send to a queue instead of toggling the LED and incrementing `presses` itself?',
      choices: [
        {
          t: 'Because deciding that the line has settled takes time, and an ISR must return at once',
          ok: true,
          why: 'The ISR fires on every bounce edge, and it can\'t wait around to see whether the line settles. The task can: it blocks on the queue with a timeout, and that is the "wait for quiet" operation.',
        },
        {
          t: 'Because `gpio_set_level` is one of the calls that are forbidden inside an ISR',
          why: "It's a single register write, and it's allowed in interrupt context. Think about what debouncing itself requires.",
        },
        {
          t: 'Because an ISR is not allowed to read or write global variables such as `presses`',
          why: "An ISR can use globals, and the edge-counting version does. Sharing them needs care, but it isn't prohibited.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'What would happen if `portYIELD_FROM_ISR()` were removed from the handler?',
      choices: [
        {
          t: 'It still works, but the button task may start up to one tick later',
          ok: true,
          why: 'The queue send is what makes the task ready. Without the yield request, the interrupted task resumes first, and the switch to the button task happens at the next tick interrupt or blocking call.',
        },
        {
          t: 'The queue send fails and the event is lost',
          why: 'The item is copied into the queue before the yield is even considered. The yield affects only when the receiver runs.',
        },
        {
          t: 'The interrupt is never acknowledged, so the handler fires again and again',
          why: 'The GPIO driver clears the interrupt status before it calls your handler. Yielding has nothing to do with acknowledging the interrupt.',
        },
      ],
    },
    {
      kind: 'circuit',
      q: 'You add a 100 nF capacitor from the input to ground and rely on a 45 kΩ pull-up (a value you measured). Roughly how long after release does the pin take to rise to about 63% of 3.3 V?',
      choices: [
        {
          t: 'About 4.5 ms',
          ok: true,
          why: 'The time constant is τ = R·C = 45 000 Ω × 100 × 10⁻⁹ F = 4.5 ms, and one time constant is the point where the voltage has reached 63%.',
        },
        {
          t: 'About 0.45 ms',
          why: 'Check the powers of ten again: 45 kΩ is 4.5 × 10⁴ Ω and 100 nF is 10⁻⁷ F.',
        },
        { t: 'About 45 ms', why: 'That would need 1 µF. 100 nF is ten times smaller than that.' },
      ],
    },
    {
      kind: 'arch',
      q: 'A battery sensor wakes once a day or when its button is pressed. Which input design fits, and why?',
      choices: [
        {
          t: 'Interrupt-driven, because the CPU can sleep until an edge arrives',
          ok: true,
          why: 'A polling loop has to wake every few milliseconds for ever. In a device that otherwise sleeps all day, those wake-ups dominate the energy budget.',
        },
        {
          t: 'Polling every 10 ms, because it is simpler and uses about the same energy',
          why: "It is simpler. But 8.6 million wake-ups a day to catch a handful of presses doesn't cost the same energy.",
        },
        {
          t: 'Polling once a second, because so few wake-ups cost almost nothing',
          why: 'A press shorter than a second would be missed entirely, and the device still wakes 86 400 times a day.',
        },
      ],
    },
  ],
};

/* =====================================================================================
 * Project 3: PWM-controlled LED and motor
 * ===================================================================================== */
const P3_STATIC = String.raw`#include <stdio.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/ledc.h"
#include "esp_err.h"
#include "esp_log.h"

#define LED_GPIO      18
#define PWM_MODE      LEDC_LOW_SPEED_MODE
#define LED_TIMER     LEDC_TIMER_0
#define LED_CHANNEL   LEDC_CHANNEL_0
#define LED_RES_BITS  13
#define LED_FREQ_HZ   5000
#define LED_DUTY_MAX  ((1U << LED_RES_BITS) - 1U)        /* 8191 */

static const char *TAG = "p3";

void app_main(void)
{
    const ledc_timer_config_t timer_cfg = {
        .speed_mode      = PWM_MODE,
        .duty_resolution = LEDC_TIMER_13_BIT,
        .timer_num       = LED_TIMER,
        .freq_hz         = LED_FREQ_HZ,
        .clk_cfg         = LEDC_AUTO_CLK,
    };
    ESP_ERROR_CHECK(ledc_timer_config(&timer_cfg));

    const ledc_channel_config_t ch_cfg = {
        .gpio_num   = LED_GPIO,
        .speed_mode = PWM_MODE,
        .channel    = LED_CHANNEL,
        .timer_sel  = LED_TIMER,
        .duty       = 0,
        .hpoint     = 0,
    };
    ESP_ERROR_CHECK(ledc_channel_config(&ch_cfg));

    uint32_t duty = LED_DUTY_MAX / 4;                     /* 25 % */
    ESP_ERROR_CHECK(ledc_set_duty(PWM_MODE, LED_CHANNEL, duty));
    ESP_ERROR_CHECK(ledc_update_duty(PWM_MODE, LED_CHANNEL));
    ESP_LOGI(TAG, "duty %u of %u", (unsigned)duty, (unsigned)LED_DUTY_MAX);

    while (1) {
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}`;

const P3_RAMP = String.raw`    /* replaces everything from "uint32_t duty = ..." to the end of app_main */
    ESP_LOGI(TAG, "ramping 0..%u", (unsigned)LED_DUTY_MAX);
    while (1) {
        for (int pct = 0; pct <= 100; pct++) {
            uint32_t duty = (LED_DUTY_MAX * (uint32_t)pct) / 100U;
            ESP_ERROR_CHECK(ledc_set_duty(PWM_MODE, LED_CHANNEL, duty));
            ESP_ERROR_CHECK(ledc_update_duty(PWM_MODE, LED_CHANNEL));
            vTaskDelay(pdMS_TO_TICKS(20));
        }
        for (int pct = 100; pct >= 0; pct--) {
            uint32_t duty = (LED_DUTY_MAX * (uint32_t)pct) / 100U;
            ESP_ERROR_CHECK(ledc_set_duty(PWM_MODE, LED_CHANNEL, duty));
            ESP_ERROR_CHECK(ledc_update_duty(PWM_MODE, LED_CHANNEL));
            vTaskDelay(pdMS_TO_TICKS(20));
        }
    }`;

const P3_FADE = String.raw`    /* replaces the software ramp's while (1) loop; keep the ESP_LOGI line above it */
    ESP_ERROR_CHECK(ledc_fade_func_install(0));
    while (1) {
        ESP_ERROR_CHECK(ledc_set_fade_time_and_start(PWM_MODE, LED_CHANNEL, LED_DUTY_MAX, 2000, LEDC_FADE_WAIT_DONE));
        ESP_ERROR_CHECK(ledc_set_fade_time_and_start(PWM_MODE, LED_CHANNEL, 0, 2000, LEDC_FADE_WAIT_DONE));
    }`;

const P3_MOTOR = String.raw`#include <stdio.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/ledc.h"
#include "esp_err.h"
#include "esp_log.h"

#define MOTOR_GPIO      23
#define PWM_MODE        LEDC_LOW_SPEED_MODE
#define MOTOR_TIMER     LEDC_TIMER_1
#define MOTOR_CHANNEL   LEDC_CHANNEL_1
#define MOTOR_RES_BITS  10
#define MOTOR_FREQ_HZ   20000
#define MOTOR_DUTY_MAX  ((1U << MOTOR_RES_BITS) - 1U)     /* 1023 */

static const char *TAG = "p3";

static void motor_set_percent(int pct)
{
    if (pct < 0)   pct = 0;
    if (pct > 100) pct = 100;
    uint32_t duty = (MOTOR_DUTY_MAX * (uint32_t)pct) / 100U;
    ESP_ERROR_CHECK(ledc_set_duty(PWM_MODE, MOTOR_CHANNEL, duty));
    ESP_ERROR_CHECK(ledc_update_duty(PWM_MODE, MOTOR_CHANNEL));
}

void app_main(void)
{
    const ledc_timer_config_t timer_cfg = {
        .speed_mode      = PWM_MODE,
        .duty_resolution = LEDC_TIMER_10_BIT,
        .timer_num       = MOTOR_TIMER,
        .freq_hz         = MOTOR_FREQ_HZ,
        .clk_cfg         = LEDC_AUTO_CLK,
    };
    ESP_ERROR_CHECK(ledc_timer_config(&timer_cfg));

    const ledc_channel_config_t ch_cfg = {
        .gpio_num   = MOTOR_GPIO,
        .speed_mode = PWM_MODE,
        .channel    = MOTOR_CHANNEL,
        .timer_sel  = MOTOR_TIMER,
        .duty       = 0,                 /* start stopped */
        .hpoint     = 0,
    };
    ESP_ERROR_CHECK(ledc_channel_config(&ch_cfg));

    while (1) {
        for (int pct = 0; pct <= 100; pct += 5) {         /* soft start */
            motor_set_percent(pct);
            ESP_LOGI(TAG, "motor %d %%", pct);
            vTaskDelay(pdMS_TO_TICKS(400));
        }
        vTaskDelay(pdMS_TO_TICKS(2000));
        for (int pct = 100; pct >= 0; pct -= 5) {
            motor_set_percent(pct);
            vTaskDelay(pdMS_TO_TICKS(200));
        }
        ESP_LOGI(TAG, "stopped");
        vTaskDelay(pdMS_TO_TICKS(3000));
    }
}`;

const P3_FIG =
  sch.open(
    580,
    260,
    'Schematic: GPIO23 drives the gate of an N-channel MOSFET that switches a DC motor on its own supply, with a flyback diode across the motor',
  ) +
  sch.box(20, 30, 130, 200, 'ESP32 DevKit', [
    [130, 'GPIO23'],
    [210, 'GND'],
  ]) +
  sch.wire('162,130 175,130', 'stroke="var(--sig1)"') +
  sch.resH(175, 130, 'R1 220 Ω') +
  sch.wire('225,130 262,130', 'stroke="var(--sig1)"') +
  sch.dot(240, 130) +
  sch.wire('240,130 240,150') +
  sch.resV(240, 150, 'R2 100 kΩ', -12) +
  sch.wire('240,200 240,210') +
  sch.dot(240, 210) +
  sch.nmos(262, 130, 'Q1') +
  sch.wire('304,156 304,210') +
  sch.dot(304, 210) +
  sch.wire('304,104 304,85') +
  sch.dot(304, 85) +
  sch.motor(304, 40, 'M1') +
  sch.wire('304,85 304,80') +
  sch.wire('304,40 304,30') +
  sch.dot(304, 30) +
  sch.wire('304,85 402,85 402,78') +
  sch.diode(402, 38, 'up', 'D1') +
  sch.wire('402,38 402,30') +
  sch.dot(402, 30) +
  sch.dot(348, 30) +
  sch.capV(348, 30, 55, '') +
  sch.dot(348, 85) +
  sch.txt(361, 54, 'C2', 'start', 'font-size="10"') +
  sch.txt(361, 66, '100 n', 'start', 'font-size="10"') +
  sch.wire('304,30 530,30', 'stroke="var(--sig3)"') +
  sch.dot(438, 30) +
  sch.capV(438, 30, 180, 'C1 220 µF') +
  sch.dot(438, 210) +
  sch.wire('530,30 530,142') +
  sch.wire('518,142 542,142') +
  sch.wire('524,150 536,150', 'stroke-width="3"') +
  sch.wire('518,158 542,158') +
  sch.wire('524,166 536,166', 'stroke-width="3"') +
  sch.wire('530,166 530,210') +
  sch.txt(546, 140, '+', 'start') +
  sch.txt(512, 152, 'BT1', 'end') +
  sch.txt(512, 165, 'motor supply', 'end', 'font-size="10"') +
  sch.wire('162,210 530,210') +
  sch.gnd(240, 210) +
  sch.txt(330, 232, 'common ground: logic GND and motor supply −', 'start', 'font-size="10"') +
  sch.close;

const p3: Lab = {
  id: 'esp-p3',
  title: 'Project 3: PWM-controlled LED and motor',
  kind: 'Project',
  minutes: 180,
  summary:
    "You'll use the LEDC peripheral to dim an LED, then drive a small DC motor through a MOSFET with a flyback diode and its own supply. Along the way you'll see why frequency and resolution trade against each other.",
  skills: ['esp-pa-ledc', 'esp-pa-mosfet-driver'],
  objectives: [
    'Explain how PWM gets an adjustable average out of a pin that can only be fully on or fully off.',
    'Configure an LEDC timer and channel, and work out the highest duty resolution you can have at a given frequency.',
    'Choose a PWM frequency for an LED and for a motor, and give your reasons.',
    'Build a low-side N-MOSFET switch, and explain what the gate resistor, the gate pull-down, the flyback diode, the bulk capacitor and the common ground are each for.',
    'Explain why you must not power a motor from the 3.3 V pin or a GPIO.',
  ],
  hardware: [
    'ESP32 DevKit, breadboard, and the LED with 330 Ω on GPIO18 from project 1.',
    '1 × small brushed DC motor rated 3–6 V (a "130-size" hobby motor is typical). Find or measure its stall current: you need it to choose the transistor and diode.',
    '1 × logic-level N-channel MOSFET. The requirement is that the datasheet specifies R_DS(on) at V_GS = 2.5 V (or lower), with a drain current rating above the motor stall current. Parts sold as "logic level" but specified only at V_GS = 4.5 V or 5 V are marginal from a 3.3 V pin. Read the *R_DS(on) versus V_GS* table before buying.',
    '1 × Schottky diode rated at least the motor stall current and the supply voltage (a 1 A, 40 V part such as 1N5819 is a common choice). Schottky because it turns on fast and drops little voltage; a slow rectifier works less well at 20 kHz.',
    '1 × 220 Ω resistor (gate series): limits the current pulse that charges the gate capacitance and damps ringing.',
    '1 × 100 kΩ resistor (gate pull-down): keeps the MOSFET off while the GPIO is floating at reset. 10 kΩ also works.',
    '1 × 220 µF electrolytic capacitor, 16 V or more (motor supply bulk capacitor) and 1 × 100 nF ceramic soldered or clipped directly across the motor terminals (suppresses brush noise).',
    'Separate motor supply: a 2 × AA or 4 × AA battery holder matched to the motor voltage, or a bench supply with a current limit.',
    'Multimeter. A logic analyser or oscilloscope helps for the frequency measurements.',
  ],
  software: ['ESP-IDF v6.1; copy the project skeleton to `p3_pwm`.'],
  background: [
    `## How a switch gives you an average

A GPIO has two output states: fully on and fully off. So how do you make an LED half as bright, or a motor run at half speed?

You switch the pin on and off faster than the load can follow, and you vary the fraction of the time it's on. That fraction is the **duty cycle**, and the rate at which the pattern repeats is the **PWM frequency**. (PWM stands for pulse-width modulation.)

The load does the averaging. An LED flickering at 5 kHz looks steadily dim because your eye averages it. For a motor, the inductance of the windings averages the current and the inertia of the rotor averages the speed.

## How LEDC generates the signal

LEDC is the ESP32's PWM peripheral, and inside it is a counter and a comparator.

A **timer** counts from 0 to 2ⁿ − 1 at a rate derived from a source clock, and then wraps round to 0. The number n is the **duty resolution** in bits: it sets how many different duty values you can choose from.

A **channel** drives its pin high when the counter passes \`hpoint\`, and low again when the pin has been high for \`duty\` counts. Several channels can share one timer, and they then share one frequency.

Now the important limit. The counter has to make 2ⁿ steps in every PWM period, and it can't step faster than its clock. So

\`f_pwm × 2ⁿ ≤ f_clock\`

Let's put numbers in. With an 80 MHz source clock, 5 kHz allows up to 13 bits (80 000 000 / 5000 = 16 000 ≥ 8192) and 20 kHz allows up to 11 bits (4000 ≥ 2048). If you ask for more, \`ledc_timer_config\` returns an error.

The 80 MHz figure is the APB clock on the original ESP32. Other chips and clock sources differ, so see the LEDC page of the ESP-IDF docs for your chip.`,
    {
      t: 'widget',
      name: 'pwm-lab',
      props: { freq: 5000, duty: 25, bits: 13 },
      caption: 'Change the frequency and the resolution here, and watch the limit appear.',
    },
    {
      t: 'callout',
      kind: 'decision',
      md: `**Which frequency should you pick?** It depends on the load.

*For an LED:* anything above a few hundred Hz hides the flicker from your eye, but cameras and moving eyes still catch it. 1 to 5 kHz is a common choice, and it still leaves you 13 bits of resolution.

*For a motor:* below about 20 kHz the windings act as a loudspeaker, and the motor whines at the PWM frequency. 20 kHz is just above hearing. Going higher still wastes energy, because every switching edge spends time with the MOSFET half-on, and those losses grow with frequency.`,
    },
    `## Why you need a transistor, and what the extra parts are for

A small motor draws hundreds of milliamps when it's running, and often more than an amp when it's stalled or starting. A GPIO should be asked for a few milliamps. So the GPIO can't carry the motor current. It only *controls* a switch that does.

The switch here is an N-channel MOSFET between the motor and ground, an arrangement called a **low-side switch**. A MOSFET turns on when its gate is a few volts above its source. Here the source is at ground, so a 3.3 V pin can drive the gate directly, as long as the MOSFET is a logic-level type.

The circuit has five more features, and each one is there to prevent a specific problem:

- **Flyback diode.** A motor winding is an inductor, and the current in an inductor can't stop instantly. When the MOSFET turns off, the winding raises the drain voltage as high as it must to keep the current flowing. That's easily tens of volts, which destroys the MOSFET. A diode across the motor, with its cathode to the positive supply, gives that current a path: it circulates through the diode and decays. With PWM this happens on every cycle.
- **Gate pull-down.** From reset until your code configures the pin, the GPIO floats. A floating gate can sit at any voltage, so the motor may run at power-up. A 100 kΩ resistor to ground holds the MOSFET off.
- **Gate resistor.** The gate is a capacitor. Charging it from a pin causes a brief current spike. 220 Ω limits that to about 15 mA peak, and it damps ringing on the gate wire.
- **Separate supply, common ground.** Motor current spikes on the 3.3 V rail make the ESP32 brown out (its supply dips too low) and reset. So give the motor its own supply. The grounds must still be joined, because the gate voltage is measured relative to the MOSFET's source. Without a common ground, the pin has no defined effect on the gate.
- **Bulk capacitor.** This supplies the current peaks locally, so that the resistance and inductance of the battery leads don't turn them into voltage dips.`,
    {
      t: 'callout',
      kind: 'warn',
      title: 'Current limits, and staying safe around the motor',
      md: `${CURRENT_NOTE}

Never connect a motor to a GPIO or to the DevKit's 3V3 pin. Secure the motor before it runs, keep fingers and hair away from the shaft, and unplug the motor supply while you rewire.`,
    },
    `${PORTING}

LEDC exists on all three chips. This project uses \`LEDC_LOW_SPEED_MODE\` because it's the only mode the S3 and C3 have.`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption:
        'The wiring for the motor stage. Hold the MOSFET with its markings facing you and read the pin order from ITS datasheet, because the order differs between parts.',
      text: String.raw`
From                          To                            Why
----------------------------  ----------------------------  ---------------------------------------
DevKit GPIO23                 R1 220 ohm, lead A            PWM signal
R1 220 ohm, lead B            Q1 gate                       limits the gate charging current
Q1 gate                       R2 100 kohm -> GND            holds Q1 off while GPIO23 floats
Q1 source                     GND rail                      low-side switch: source at ground
Q1 drain                      motor terminal B              Q1 completes the motor's path to ground
Motor terminal A              motor supply +                motor gets the full supply voltage
D1 cathode (striped end)      motor supply + (terminal A)   flyback path; cathode to +, or it shorts
D1 anode                      Q1 drain (terminal B)
C1 220 uF +                   motor supply +                local reservoir; observe polarity
C1 220 uF -                   GND rail
C2 100 nF                     across the motor terminals    brush-noise suppression
Motor supply -                GND rail                      COMMON GROUND with the DevKit
DevKit GND                    GND rail

Do NOT connect motor supply + to any DevKit pin.
`,
    },
    {
      t: 'figure',
      svg: P3_FIG,
      caption:
        'The low-side MOSFET switch. D1 is the flyback diode: when Q1 turns off, the motor current carries on through D1 and so does not force the drain voltage up. C2 (100 nF) sits directly across the motor terminals, and C1 is the bulk capacitor across the motor supply.',
    },
    {
      t: 'widget',
      name: 'transistor-switch',
      props: { type: 'nmos', challenge: 'motor' },
      caption:
        'Build the same stage in simulation. If you want to see what happens without the flyback diode, remove it here and never on your bench.',
    },
  ],
  steps: [
    {
      title: 'A fixed 25 % duty on the LED',
      blocks: [
        `We'll start with the LED from project 1. It's a safe load, and you can see the result with your own eyes.`,
        {
          t: 'predict',
          q: 'The pin will be high 25 % of the time at 5 kHz. A multimeter on DC volts is connected from GPIO18 to GND. What will it read?',
          choices: [
            {
              t: 'About 0.8 V, the average over many cycles',
              ok: true,
              why: "A DC meter averages over many cycles, and 25 % of 3.3 V is about 0.83 V. The pin itself is never at 0.8 V. It's at 3.3 V for a quarter of the time and at 0 V for the rest.",
            },
            {
              t: 'About 3.3 V, because the meter holds the peaks',
              why: "A DC voltmeter integrates over a fraction of a second, which is thousands of PWM cycles. It can't follow a 5 kHz signal.",
            },
            {
              t: 'It jumps between 0 V and 3.3 V as the pin switches',
              why: "That's what you saw at 1 Hz in project 1. At 5 kHz the changes are far faster than the meter updates.",
            },
          ],
          reveal:
            "This gives you a way to check a duty cycle with nothing but a multimeter: V_avg / 3.3 V. It works on the pin. Across the LED it doesn't scale linearly, because the LED voltage is roughly constant whenever the LED conducts.",
        },
        { t: 'code', lang: 'c', status: 'idf-built', code: P3_STATIC, caption: 'main/main.c, version 1: fixed duty' },
        `**You should see** the LED clearly dimmer than full on, with no visible flicker, and \`duty 2047 of 8191\` in the log.

**Measure** GPIO18 to GND on DC volts. You should get about 0.8 V. Then change the duty to one half and to three quarters, re-flash each time, and record the meter reading. Plot the three points. They should lie on a straight line through zero.

There's also a way to see the PWM itself. Wave the board quickly from side to side in a dim room. You should see a dotted trail where a steady light would leave a continuous streak. The movement spreads the on and off times out in space.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise A.** This program is meant to set 50 % duty but the LED stays off, with no error in the log. What is missing?`,
          code: String.raw`ESP_ERROR_CHECK(ledc_timer_config(&timer_cfg));
ESP_ERROR_CHECK(ledc_channel_config(&ch_cfg));          /* .duty = 0 */
ESP_ERROR_CHECK(ledc_set_duty(PWM_MODE, LED_CHANNEL, LED_DUTY_MAX / 2));
ESP_LOGI(TAG, "duty set");`,
          hints: [
            'Compare this with version 1, line by line, starting after the channel configuration.',
            'Why might the hardware want a new duty value to take effect only at a moment it chooses?',
          ],
          answer: { type: 'text', accept: ['update', 'ledc_update_duty'], nudge: 'One call from version 1 is absent.' },
          solution: `\`ledc_update_duty()\` is missing. Setting the duty takes two calls, and here's what each does.

\`ledc_set_duty\` only writes the new value into the channel's duty register, where it waits. \`ledc_update_duty\` sets the bits that tell the hardware to load it.

Why two steps? The peripheral applies the new duty at the start of a PWM period, so the output never contains a truncated or stretched pulse. The two-step design also lets you prepare several channels and then update them together.`,
        },
      ],
    },
    {
      title: 'Fade in software, then let the hardware do it',
      blocks: [
        `A fixed duty is the simplest case. Now make it change: replace the fixed duty with a ramp from 0 to 100 % and back, one percent every 20 ms.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-checked',
          code: P3_RAMP,
          caption: 'Version 2: a software ramp (this is a fragment, and the configuration above it is unchanged)',
        },
        `**You should see** the LED "breathe" with a 4 s period.

Look closely at the dim end. The brightness seems to rise quickly at first, and then hardly change over the upper half. That's your eye, which responds roughly logarithmically, so equal steps in duty aren't equal steps in brightness. The challenge at the end comes back to this.

In version 2 the CPU sets every step. LEDC can also ramp the duty itself, in hardware, so the CPU isn't involved between the start point and the end point:`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-checked',
          code: P3_FADE,
          caption: 'Version 3: a hardware fade (fragment)',
        },
        `**You should see** a smoother fade. The software ramp took 100 coarse steps, and the hardware steps through every duty value its resolution allows.`,
        {
          t: 'exercise',
          prompt:
            'The LED timer runs at 5 kHz from an 80 MHz clock. What is the largest whole number of bits of duty resolution it can have?',
          hints: [
            'The counter needs 2ⁿ clock ticks in every PWM period. How many clock ticks does one period contain?',
            '80 000 000 / 5000 = 16 000. Which is the largest power of two that fits into that?',
          ],
          answer: { type: 'number', value: 13, tol: 0 },
          solution: `One period contains 80 000 000 / 5000 = 16 000 clock ticks. Now look for the largest power of two that fits: 2¹³ = 8192 fits, and 2¹⁴ = 16 384 doesn't. So the answer is **13 bits**.

You might notice that 8192 doesn't divide 16 000 evenly. The driver still gets the exact frequency, by using a fractional clock divider (here 16 000 / 8192 ≈ 1.95).`,
        },
      ],
    },
    {
      title: 'Build the MOSFET stage and test it without PWM',
      blocks: [
        `Unplug USB and the motor supply, then build the motor stage from the wiring table. Before you connect the motor supply, check three things with the multimeter:

- Continuity between DevKit GND and motor-supply negative: the meter should **beep**. That's the common ground.
- Resistance from Q1 gate to GND: about 100 kΩ. That's the pull-down.
- Diode range across D1: one direction shows a few hundred mV, and the other shows open. The striped end goes to motor supply +.

Now run a test that involves no firmware at all, the same idea as step 3 of project 1. Leave the R1 lead that goes to GPIO23 unconnected, and connect the motor supply. The motor must be **off**, because the pull-down holds the gate low.

Touch the free R1 lead to the DevKit's 3V3 pin. The motor must **run**. Take the lead away, and the motor stops.`,
        {
          t: 'predict',
          q: 'During that test, with the gate at 3.3 V and the motor running, you measure the voltage from Q1 drain to ground. What tells you the MOSFET is properly on?',
          choices: [
            {
              t: 'A small drain voltage, typically well under 0.2 V',
              ok: true,
              why: "A MOSFET that's fully on looks like a small resistance, so V_DS = I × R_DS(on) is small, and almost all the supply voltage is across the motor. If you measure half a volt or more, the gate drive is too low for this part and it will run hot.",
            },
            {
              t: 'A drain voltage equal to the supply voltage',
              why: "That's what you see when the MOSFET is off. No current flows, so there's no drop across the motor, and the drain sits at the supply.",
            },
            {
              t: 'A drain voltage of exactly 3.3 V, matching the gate',
              why: "The gate controls the channel. It doesn't set the drain voltage. The drain voltage is whatever the motor current drops across the channel resistance.",
            },
          ],
          reveal:
            'Measure it and write it down. From V_DS and the motor current you can estimate R_DS(on), and compare it with the datasheet figure at V_GS near 3.3 V. Then touch the MOSFET after 30 s. It should be barely warm.',
        },
        {
          t: 'exercise',
          prompt: `**Debugging exercise B.** On another bench the same test fails in a specific way: with the gate lead on 3V3 the motor does not move, and the multimeter reads 0 V between the Q1 gate and the Q1 source. Yet it reads 3.3 V between the gate and the DevKit's GND pin. What is wrong?`,
          hints: [
            'A MOSFET responds to its gate voltage measured relative to its own source, and to nothing else.',
            'What is supposed to connect the DevKit GND pin to the Q1 source? Is it there?',
          ],
          answer: {
            type: 'text',
            accept: ['ground', 'gnd', 'common'],
            nudge:
              'Two measurements with different reference points disagree. What should join those reference points?',
          },
          solution: `There is **no common ground**. The Q1 source is on the motor supply's negative terminal, and nothing connects that terminal to the DevKit's GND.

The two supplies float relative to each other. So "3.3 V on the gate" is true measured against the DevKit's ground, but it has no defined meaning at the MOSFET, which only cares about gate relative to source. The fix is to connect motor-supply negative to DevKit GND.

Why does the meter read 0 V from gate to source, and not some random value? Because its own input resistance and R2 pull the two floating circuits together.`,
        },
      ],
    },
    {
      title: 'Drive the motor with 20 kHz PWM',
      blocks: [
        `The stage works by hand, so now let the ESP32 drive it. Connect the R1 lead to GPIO23.

The motor gets its own LEDC timer and channel. Remember that channels on one timer share a frequency, and the motor needs a different frequency from the LED.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P3_MOTOR,
          caption: 'main/main.c, version 4: motor soft start and stop',
        },
        `**You should see** the log count up in 5 % steps. The motor won't move for the first few steps. Then it starts, speeds up to full speed, holds, slows down and stops.

Two things are worth noting as it runs. First, note the percentage at which the motor first turns. Below that, the average current can't overcome static friction. Second, notice that on the way down it keeps turning at a *lower* percentage than it needed to start. Record both numbers.

**Measure:**
- DC volts across the motor terminals at 25, 50 and 75 %. You should see the reading rise with duty, though not exactly in proportion, because the motor generates its own voltage while it coasts.
- DC volts from the DevKit 3V3 pin to GND while the motor starts. It should stay steady. If it dips, your grounds share a thin wire with the motor current. Move the motor-supply ground connection close to the MOSFET source.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise C.** To get finer speed control, someone changes the motor timer to 13 bits and keeps 20 kHz. The board now reboots in a loop, printing an LEDC error and then \`abort()\`. Explain, and give the largest resolution that works at 20 kHz from an 80 MHz clock.`,
          code: String.raw`.duty_resolution = LEDC_TIMER_13_BIT,
.freq_hz         = 20000,`,
          hints: [
            'How many counter steps have to fit into one PWM period? And how many clock ticks does one period contain?',
            'Apply the limit from the background section, f_pwm × 2ⁿ ≤ f_clock, with f_pwm = 20 000 and f_clock = 80 000 000.',
          ],
          answer: { type: 'number', value: 11, tol: 0, unit: 'bits' },
          solution: `Check the request against the limit first. 20 000 × 8192 = 163.84 MHz, which is more than the 80 MHz source clock. Put another way, the counter can't count 8192 steps in 50 µs.

So \`ledc_timer_config\` returns an error saying the requested frequency and resolution can't be achieved, and \`ESP_ERROR_CHECK\` aborts. The board reboots, hits the same call, and aborts again. That's the loop.

Now for what does work. One period contains 80 000 000 / 20 000 = 4000 ticks. 2¹¹ = 2048 fits and 2¹² doesn't, so the most you can have is **11 bits**.

For a motor, you don't need even that. 10 bits (0.1 % steps) is already far finer than the mechanics can resolve.`,
        },
      ],
    },
    {
      title: 'See why the supply is separate and the diode is there',
      blocks: [
        `This step has two exercises that you work out by reasoning. They're about faults you should **not** create on your bench.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise D.** A learner has no battery holder and powers a 3 V motor from the DevKit's 3V3 pin "just to try". The MOSFET stage is otherwise correct. Each time the motor starts, the monitor shows a line containing \`Brownout detector was triggered\` and the boot log repeats. Explain the chain of cause and effect.`,
          hints: [
            "How much current does the motor draw at the instant it starts from rest, compared with when it's running?",
            'What supplies the 3.3 V rail on a DevKit? How much current can that part deliver, and what else depends on it?',
          ],
          solution: `Follow the chain one link at a time.

A spinning motor generates a voltage of its own, called **back-EMF**, that opposes the supply and limits the current. A stationary motor generates none. So at start it draws its stall current, which is often several times its running current.

The DevKit's 3.3 V rail comes from a small regulator fed by USB, and that regulator also has to supply the ESP32. (Check the regulator's datasheet for its limit.) The motor's start-up surge pulls the rail down.

The ESP32's brownout detector sees the supply fall below its threshold and resets the chip. Reset turns the PWM off, the rail recovers, the program starts, the motor starts, and the cycle repeats.

The fix is the separate motor supply with a bulk capacitor and a common ground. The brownout detector is doing its job here, so don't disable it.`,
        },
        {
          t: 'widget',
          name: 'circuit-debug',
          props: { scenario: 'brownout' },
          caption: 'Here is the same fault in simulation, with meter probes you can move around.',
        },
        {
          t: 'predict',
          q: 'Suppose D1 were left out and the motor is carrying 300 mA when Q1 turns off. What happens at the drain in the next microsecond?',
          choices: [
            {
              t: 'The drain voltage shoots far above the supply until something breaks down',
              ok: true,
              why: "The winding's inductance keeps the 300 mA flowing. With the MOSFET off and no diode, the current has no path, so the voltage rises (V = L·di/dt) until the MOSFET avalanches, which means it breaks down and conducts anyway. Repeated 20 000 times a second, that heats the MOSFET and eventually destroys it, and it couples noise into everything nearby.",
            },
            {
              t: 'The current stops at once and the drain simply rests at the supply voltage',
              why: 'That would be true for a resistor. An inductor stores energy in its magnetic field, and that energy has to go somewhere.',
            },
            {
              t: 'The drain is pulled far below ground, because the winding reverses its current',
              why: 'The winding acts to keep the current flowing in the same direction as before, into the drain node. Think about which way that pushes the voltage of the node.',
            },
          ],
          reveal:
            'With D1 fitted, the drain rises only one diode drop above the supply, and the current circulates through the motor and the diode. If you have an oscilloscope, look at the drain with D1 in place. You should see a square wave from near 0 V to slightly above the supply voltage.',
        },
      ],
    },
  ],
  walkthrough: [
    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      code: P3_MOTOR,
      caption: 'Version 4 again, with a note on each part',
      explain: [
        {
          lines: at(P3_MOTOR, '#define PWM_MODE'),
          md: 'Low-speed mode is available on every ESP32-family chip. In this mode, changes to the registers only take effect after an explicit update, and the driver does that update for you.',
        },
        {
          lines: at(P3_MOTOR, 'static void motor_set_percent', /^}$/),
          md: "This function converts a percentage into a compare value. It then uses the two calls you met in debugging exercise A.\n\n`ledc_set_duty` writes the value to the channel's duty register, where it has no effect yet. `ledc_update_duty` sets the duty-start bit and, in low-speed mode, the parameter-update bit. The hardware then loads the value at the next counter overflow, so every PWM period is complete.",
        },
        {
          lines: at(P3_MOTOR, 'const ledc_timer_config_t', 'ledc_timer_config(&timer_cfg)'),
          md: "`ledc_timer_config` does three things. It selects the source clock, it works out the fractional divider that gives 20 kHz with a 1024-step counter (80 MHz / (20 000 × 1024) ≈ 3.9), and it writes the timer's configuration register.\n\n`LEDC_AUTO_CLK` lets the driver pick a source clock that can reach what you asked for.",
        },
        {
          lines: at(P3_MOTOR, 'const ledc_channel_config_t', 'ledc_channel_config(&ch_cfg)'),
          md: "`ledc_channel_config` binds channel 1 to timer 1, and writes `hpoint` (the counter value at which the output goes high) and the initial duty. It also routes the channel's output signal to GPIO23 through the GPIO matrix.\n\nFrom here on, the LEDC peripheral drives the pin, and `GPIO_OUT_REG` no longer does.",
        },
        {
          lines: at(P3_MOTOR, '.duty       = 0'),
          md: 'Starting at duty 0 matters. The motor must not jump when the channel is first connected to the pin.',
        },
        {
          lines: at(P3_MOTOR, 'soft start', /^ {8}}$/),
          md: 'The soft start limits the current surge at start-up. Each step lasts 400 ms, which is slow enough for you to watch. A product would ramp in a few hundred milliseconds in total.',
        },
      ],
    },
    `**What changed on the pin.** In projects 1 and 2 the pad's output came from the GPIO output register. \`ledc_channel_config\` changed the GPIO matrix output selection for the pad, so that it now takes the LEDC channel's signal.

That has a consequence you might trip over later. If you call \`gpio_set_level\` on that pin, nothing happens, until you route the pin back with \`gpio_config\` (or stop the channel).

**The top of the duty range.** With n bits, the value 2ⁿ − 1 leaves the output low for one count per period (99.9 % at 10 bits). The ESP-IDF v6.1 header gives the valid range as 0 to 2ⁿ inclusive, so 2ⁿ is a true 100 %.

There's a caveat. The LEDC documentation adds that on some chips 2ⁿ must not be used when the timer runs at its *maximum* resolution, because the hardware duty counter overflows. Check that note for your target. For a motor the difference doesn't matter.`,
  ],
  testing: [
    `Work through these checks in order. Each one says how to make the observation and what you should see.

| Check | How | You should see |
|---|---|---|
| LED duty | DC volts from GPIO18 to GND at 25/50/75 % | about 0.8 / 1.65 / 2.5 V |
| PWM frequency | Multimeter Hz range, or logic analyser, on GPIO18 | 5.00 kHz |
| Gate held off | Motor supply on, ESP32 held in reset (press and hold EN) | motor stationary |
| MOSFET fully on | DC volts from drain to source, gate at 3.3 V, motor running | well under 0.2 V |
| Motor PWM | Logic analyser on GPIO23, 1 MHz sampling or more | 50 µs period; high time = duty × 50 µs |
| Motor ramp | Watch and listen | smooth rise in speed, no audible whine at 20 kHz |
| Rail integrity | DC volts from 3V3 to GND while the motor starts | no dip; no brownout resets in the log |
| Thermal | Finger on Q1 and D1 after 2 minutes at 50 % | warm at most. Hot means the wrong MOSFET, a reversed or slow diode, or a stalled motor |

**A frequency experiment.** Change \`MOTOR_FREQ_HZ\` to 1000 and re-flash. You should hear the motor whine at 1 kHz. That whine is the reason we chose 20 kHz. Put the value back afterwards.

**If you have a logic analyser, put it on GPIO23.** At the 50 % step you should measure 25 µs high and 25 µs low. Never connect a logic analyser input to the MOSFET drain or the motor terminals, because the voltages there exceed logic levels.`,
    {
      t: 'callout',
      kind: 'hw',
      md: `How far can you trust these instruments? A multimeter's Hz range and a cheap logic analyser both lose accuracy near their limits.

A 24 MHz analyser samples every 42 ns. Per edge, that's under 0.1 % of a 50 µs period, which is adequate.

The meter's DC reading of a PWM signal can be trusted only if the meter averages properly at that frequency. Cross-check one point with the analyser.`,
    },
  ],
  troubleshooting: [
    {
      symptom: 'The ESP32 resets or logs a brownout when the motor starts',
      cause:
        'The motor current is being drawn from the DevKit rail, or the motor supply shares a thin ground wire with the logic.',
      fix: 'Give the motor a separate supply, put a bulk capacitor at the motor stage, and join the grounds at one point near the MOSFET source.',
    },
    {
      symptom: 'The motor never runs, and the gate measures 3.3 V relative to DevKit GND',
      cause:
        'There is no common ground, or the drain and source are swapped (the pinout was read from the wrong datasheet).',
      fix: 'Check for continuity from motor-supply negative to DevKit GND. Then re-read the MOSFET pinout for your exact part and package.',
    },
    {
      symptom: 'The motor runs at power-up, or while the ESP32 is in reset',
      cause: "The gate pull-down is missing, or it's on the wrong side of R1 and so isn't connected to the gate.",
      fix: 'Fit 10 to 100 kΩ from the gate itself to ground.',
    },
    {
      symptom: 'The motor runs weakly and the MOSFET gets hot',
      cause:
        "The MOSFET isn't fully on at V_GS = 3.3 V (it isn't a true logic-level part), so it drops volts and dissipates power.",
      fix: "Measure V_DS while it's on. Use a part whose R_DS(on) is specified at V_GS = 2.5 V.",
    },
    {
      symptom: 'The motor runs at full speed whatever the duty, and the diode gets hot',
      cause:
        'The flyback diode is fitted backwards. It conducts from supply to drain and bypasses nothing, or it shorts the supply through the MOSFET when the MOSFET is on.',
      fix: 'Disconnect power at once. The striped (cathode) end goes to motor supply +.',
    },
    {
      symptom: 'A reboot loop with an LEDC error about frequency and resolution',
      cause: 'You asked for an f × 2ⁿ that is more than the source clock.',
      fix: 'Lower the resolution or the frequency until f × 2ⁿ ≤ f_clock.',
    },
    {
      symptom: 'Changing the duty in code has no effect',
      cause: "`ledc_update_duty` isn't being called, or you're passing the wrong speed mode or channel.",
      fix: 'Call set and then update, with the same mode and channel that you configured.',
    },
    {
      symptom: 'You can hear a whine from the motor',
      cause: 'The PWM frequency is in the audible range.',
      fix: 'Use about 20 kHz or more, and reduce the resolution to suit.',
    },
    {
      symptom: 'Serial output or other circuits glitch while the motor runs',
      cause: 'Brush noise from the motor is being radiated and conducted into the rest of the circuit.',
      fix: 'Fit a 100 nF ceramic capacitor directly across the motor terminals. Twist the motor leads together and keep them away from signal wires.',
    },
  ],
  challenge: `**A speed control with a perceptually even dimmer.** This one is yours to work out, and no solution is given.

1. Combine this project with project 2. Each short press of the button steps the motor through off, 40 %, 70 % and 100 %. A change of speed must ramp over about half a second, and must never jump.
2. If the motor is commanded from standstill to a speed below the starting threshold you measured, give it a brief "kick" at a higher duty first. Decide the kick's duty and duration by experiment, and justify them from your notes.
3. Make the LED on GPIO18 show the speed, with brightness steps that *look* evenly spaced. Design the mapping yourself. The usual approach is a lookup table computed from a power law. Explain in your notebook why a 13-bit resolution matters at the dim end.
4. Decide what the motor should do if the button task stops responding, and say what in your design guarantees that. Which component keeps the motor off if the ESP32 itself resets?`,
  quiz: [
    {
      kind: 'concept',
      q: 'You need a 40 kHz PWM from an 80 MHz source clock. What is the highest duty resolution available?',
      choices: [
        {
          t: '10 bits',
          ok: true,
          why: "One period contains 80 000 000 / 40 000 = 2000 clock ticks. 2¹⁰ = 1024 fits into that, and 2¹¹ = 2048 doesn't.",
        },
        { t: '11 bits', why: '2¹¹ is 2048, and only 2000 clock ticks fit in one 25 µs period.' },
        {
          t: '13 bits, the same as at 5 kHz',
          why: "The resolution isn't fixed. A faster PWM leaves fewer clock ticks in each period, so there are fewer distinct duty values to choose from.",
        },
      ],
    },
    {
      kind: 'circuit',
      q: 'The flyback diode is installed with its cathode on the MOSFET drain and its anode on the positive supply. What happens when the MOSFET turns on?',
      choices: [
        {
          t: 'The diode conducts from the supply to the drain, shorting the supply through the MOSFET',
          ok: true,
          why: 'With the MOSFET on, the drain is pulled to ground. An anode at the supply and a cathode at ground is the conducting direction. So the motor is bypassed, and the current is limited only by the supply, the diode and the MOSFET.',
        },
        {
          t: 'Nothing unusual, because a diode across a motor protects it in either direction',
          why: "A diode conducts one way only. In the correct orientation it's reverse biased while the MOSFET is on. Work out which way it's biased here.",
        },
        {
          t: 'The motor runs backwards, because the diode reverses the polarity across it',
          why: "The direction depends on the polarity of the voltage across the motor, and a diode in parallel doesn't reverse that.",
        },
      ],
    },
    {
      kind: 'circuit',
      q: 'Why is R2 (100 kΩ, gate to ground) needed if the firmware sets the duty to 0 at start-up?',
      choices: [
        {
          t: 'Because the GPIO floats from power-on until the firmware configures it',
          ok: true,
          why: 'While the pin is high-impedance, nothing else defines the gate voltage. And that lasts a while: the boot ROM, the bootloader and the start-up code all run for a noticeable time before `app_main`. A floating gate holds whatever charge it picks up, and that can turn the MOSFET partly or fully on.',
        },
        {
          t: 'Because a MOSFET gate needs a small steady current path to stay switched on',
          why: 'A MOSFET gate is insulated. It draws current only while its capacitance is charging or discharging.',
        },
        {
          t: 'Because it protects the GPIO from the motor supply voltage if the MOSFET fails',
          why: 'The gate is insulated from the drain, and R2 goes to ground. It offers no protection against a fault on the drain side.',
        },
      ],
    },
    {
      kind: 'code',
      q: 'What does this fragment do to the motor?',
      code: String.raw`ledc_set_duty(PWM_MODE, MOTOR_CHANNEL, 512);
ledc_set_duty(PWM_MODE, MOTOR_CHANNEL, 256);
ledc_update_duty(PWM_MODE, MOTOR_CHANNEL);`,
      choices: [
        {
          t: 'It goes to about 25 %; the 50 % value is never output',
          ok: true,
          why: 'Each set call overwrites the value that is waiting. Only the update call loads a value into the hardware, and by then the waiting value is 256 of 1023.',
        },
        {
          t: 'It runs briefly at 50 % and then settles at 25 %',
          why: 'A stored duty value has no effect on the output until the update call. By the time that call runs, the first value has been overwritten.',
        },
        {
          t: 'It keeps its previous speed, because the two sets cancel out',
          why: 'Nothing cancels. The update call applies whichever value was stored last.',
        },
      ],
    },
    {
      kind: 'concept',
      q: 'What would happen if you raised the motor PWM frequency from 20 kHz to 300 kHz, keeping everything else?',
      choices: [
        {
          t: 'Resolution drops to 8 bits, and the MOSFET runs hotter because switching losses rise',
          ok: true,
          why: '80 MHz / 300 kHz ≈ 266 ticks per period, so you get 8 bits at most. The heat comes from the gate. Charged through 220 Ω from a GPIO, it takes a fixed time to switch, and at 300 kHz that time is a significant part of the 3.3 µs period.',
        },
        {
          t: 'The motor spins proportionally faster, because it gets fifteen times as many pulses',
          why: 'Speed follows the average voltage, and the duty sets that. How often the switching repeats has no part in it.',
        },
        {
          t: 'Nothing changes except that the whine moves further above the range of hearing',
          why: "You already can't hear it at 20 kHz. Going higher has costs of its own.",
        },
      ],
    },
    {
      kind: 'circuit',
      q: "A motor has a stall current of 1.2 A at 6 V. The MOSFET's datasheet gives R_DS(on) = 0.05 Ω at V_GS = 2.5 V. Roughly how much power does the MOSFET dissipate while the motor is stalled and the MOSFET is fully on?",
      choices: [
        {
          t: 'About 72 mW',
          ok: true,
          why: "P = I² × R = 1.2² × 0.05 = 0.072 W. That's why a MOSFET that is fully on stays cool. A partly-on one has a much larger effective resistance, and it doesn't stay cool.",
        },
        {
          t: 'About 7.2 W',
          why: "That's 1.2 A × 6 V, which is the power drawn from the supply. Nearly all of that is dissipated in the motor, and very little of it in the switch.",
        },
        {
          t: 'About 60 mW',
          why: "That's I × R, which gives the voltage drop (0.06 V). A voltage isn't a power yet. Multiply by the current once more.",
        },
      ],
    },
  ],
};

/* =====================================================================================
 * Project 4: Temperature and environmental sensor (analog, on the ADC)
 * ===================================================================================== */
const P4_RAW = String.raw`#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_adc/adc_oneshot.h"
#include "esp_err.h"
#include "esp_log.h"

#define SENSOR_GPIO 34            /* ADC1 channel 6 on the original ESP32 */

static const char *TAG = "p4";

void app_main(void)
{
    adc_unit_t unit;
    adc_channel_t chan;
    ESP_ERROR_CHECK(adc_oneshot_io_to_channel(SENSOR_GPIO, &unit, &chan));
    ESP_LOGI(TAG, "GPIO%d is ADC unit %d, channel %d", SENSOR_GPIO, (int)unit + 1, (int)chan);

    adc_oneshot_unit_handle_t adc;
    const adc_oneshot_unit_init_cfg_t unit_cfg = {
        .unit_id = unit,
    };
    ESP_ERROR_CHECK(adc_oneshot_new_unit(&unit_cfg, &adc));

    const adc_oneshot_chan_cfg_t chan_cfg = {
        .atten    = ADC_ATTEN_DB_12,
        .bitwidth = ADC_BITWIDTH_DEFAULT,
    };
    ESP_ERROR_CHECK(adc_oneshot_config_channel(adc, chan, &chan_cfg));

    while (1) {
        int raw_min = 1 << 30, raw_max = 0, sum = 0;
        for (int i = 0; i < 64; i++) {
            int raw;
            ESP_ERROR_CHECK(adc_oneshot_read(adc, chan, &raw));
            if (raw < raw_min) raw_min = raw;
            if (raw > raw_max) raw_max = raw;
            sum += raw;
        }
        ESP_LOGI(TAG, "raw min %d  max %d  mean %d  spread %d",
                 raw_min, raw_max, sum / 64, raw_max - raw_min);
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}`;

const P4_FINAL = String.raw`#include <stdio.h>
#include <stdbool.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_adc/adc_oneshot.h"
#include "esp_adc/adc_cali.h"
#include "esp_adc/adc_cali_scheme.h"
#include "esp_err.h"
#include "esp_log.h"

#define SENSOR_GPIO  34            /* ADC1 channel 6 on the original ESP32 */
#define SENSOR_ATTEN ADC_ATTEN_DB_12
#define SAMPLES      64

static const char *TAG = "p4";

static adc_oneshot_unit_handle_t s_adc;
static adc_channel_t             s_chan;
static adc_cali_handle_t         s_cali;      /* NULL when no calibration scheme is available */

/* Create whichever calibration scheme this chip supports. */
static bool cali_init(adc_unit_t unit, adc_channel_t chan, adc_atten_t atten, adc_cali_handle_t *out)
{
    esp_err_t err = ESP_ERR_NOT_SUPPORTED;
#if ADC_CALI_SCHEME_CURVE_FITTING_SUPPORTED
    const adc_cali_curve_fitting_config_t cfg = {
        .unit_id  = unit,
        .chan     = chan,
        .atten    = atten,
        .bitwidth = ADC_BITWIDTH_DEFAULT,
    };
    err = adc_cali_create_scheme_curve_fitting(&cfg, out);
#elif ADC_CALI_SCHEME_LINE_FITTING_SUPPORTED
    (void)chan;
    const adc_cali_line_fitting_config_t cfg = {
        .unit_id  = unit,
        .atten    = atten,
        .bitwidth = ADC_BITWIDTH_DEFAULT,
    };
    err = adc_cali_create_scheme_line_fitting(&cfg, out);
#else
    (void)unit; (void)chan; (void)atten; (void)out;
#endif
    return err == ESP_OK;
}

/* Average SAMPLES conversions and return the pin voltage in millivolts. */
static int read_millivolts(void)
{
    int sum = 0;
    for (int i = 0; i < SAMPLES; i++) {
        int raw;
        ESP_ERROR_CHECK(adc_oneshot_read(s_adc, s_chan, &raw));
        sum += raw;
    }
    int raw_mean = sum / SAMPLES;

    int mv;
    if (s_cali != NULL) {
        ESP_ERROR_CHECK(adc_cali_raw_to_voltage(s_cali, raw_mean, &mv));
    } else {
        mv = raw_mean * 3300 / 4095;          /* rough: assumes an ideal 12-bit, 3.3 V converter */
    }
    return mv;
}

/* TMP36: 500 mV at 0 C, 10 mV per degree. Result in tenths of a degree. */
static int tmp36_decidegrees(int mv)
{
    return mv - 500;                           /* 1 mV = 0.1 C */
}

void app_main(void)
{
    adc_unit_t unit;
    ESP_ERROR_CHECK(adc_oneshot_io_to_channel(SENSOR_GPIO, &unit, &s_chan));

    const adc_oneshot_unit_init_cfg_t unit_cfg = {
        .unit_id = unit,
    };
    ESP_ERROR_CHECK(adc_oneshot_new_unit(&unit_cfg, &s_adc));

    const adc_oneshot_chan_cfg_t chan_cfg = {
        .atten    = SENSOR_ATTEN,
        .bitwidth = ADC_BITWIDTH_DEFAULT,
    };
    ESP_ERROR_CHECK(adc_oneshot_config_channel(s_adc, s_chan, &chan_cfg));

    if (!cali_init(unit, s_chan, SENSOR_ATTEN, &s_cali)) {
        s_cali = NULL;
        ESP_LOGW(TAG, "no ADC calibration available: voltages are approximate");
    }

    while (1) {
        int mv = read_millivolts();
        int t10 = tmp36_decidegrees(mv);
        int frac = t10 % 10;
        if (frac < 0) frac = -frac;
        ESP_LOGI(TAG, "%d mV  ->  %s%d.%d C", mv, (t10 < 0 && t10 > -10) ? "-" : "", t10 / 10, frac);
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}`;

const P4_NTC = String.raw`#include <math.h>

#define VSUPPLY_MV   3300.0    /* measure your 3V3 rail with the multimeter and put the value here */
#define R_FIXED      10000.0   /* R1, the top resistor: measure it too                           */
#define NTC_R25      10000.0   /* thermistor resistance at 25 C, from its datasheet               */
#define NTC_BETA     3950.0    /* B (beta) constant, from the thermistor datasheet                */

/* Divider: 3V3 -- R_FIXED --+-- NTC -- GND, ADC on the junction. */
static double ntc_celsius(int mv)
{
    double v   = (double)mv;
    double r   = R_FIXED * v / (VSUPPLY_MV - v);                 /* thermistor resistance now */
    double inv = 1.0 / 298.15 + log(r / NTC_R25) / NTC_BETA;     /* 1/T in 1/kelvin           */
    return 1.0 / inv - 273.15;
}`;

const P4_FIG =
  sch.open(
    610,
    250,
    'Schematic: TMP36 output to GPIO34 with a supply decoupling capacitor, and the alternative thermistor voltage divider',
  ) +
  sch.box(20, 14, 130, 206, 'ESP32 DevKit', [
    [55, '3V3'],
    [120, 'GPIO34'],
    [200, 'GND'],
  ]) +
  sch.wire('162,55 350,55', 'stroke="var(--sig3)"') +
  sch.wire('162,200 350,200') +
  `<rect x="225" y="95" width="80" height="50" rx="4" fill="var(--surface)"/>` +
  sch.txt(265, 124, 'U1 TMP36', 'middle', 'font-weight="600"') +
  sch.wire('265,55 265,95') +
  sch.dot(265, 55) +
  sch.txt(270, 88, '+Vs', 'start', 'font-size="10"') +
  sch.wire('265,145 265,200') +
  sch.dot(265, 200) +
  sch.txt(270, 160, 'GND', 'start', 'font-size="10"') +
  sch.wire('162,120 225,120', 'stroke="var(--sig1)"') +
  sch.txt(194, 113, 'Vout', 'middle', 'font-size="10"') +
  sch.capV(350, 55, 145, 'C1 100 nF') +
  sch.gnd(265, 200) +
  sch.wire('405,25 405,235', 'stroke-dasharray="3 5" opacity=".5"') +
  sch.txt(495, 22, 'Variant B: thermistor', 'middle', 'font-weight="600"') +
  sch.rail(480, 50, '3V3') +
  sch.resV(480, 50, 'R1 10 kΩ') +
  sch.wire('480,100 480,130') +
  sch.dot(480, 115) +
  sch.wire('480,115 445,115', 'stroke="var(--sig1)"') +
  sch.txt(474, 129, 'to GPIO34', 'end', 'font-size="10"') +
  sch.resV(480, 130, 'RT1 NTC 10 kΩ') +
  sch.wire('468,172 492,138', 'stroke-width="1.2"') +
  sch.wire('492,138 499,138', 'stroke-width="1.2"') +
  sch.wire('480,180 480,200') +
  sch.gnd(480, 200) +
  sch.close;

const p4: Lab = {
  id: 'esp-p4',
  title: 'Project 4: Temperature and environmental sensor',
  kind: 'Project',
  minutes: 180,
  summary:
    "You'll measure temperature with an analog sensor on the ADC. You look at the raw noise, average it, calibrate the result into millivolts, convert that to degrees, and check the answer against a multimeter.",
  skills: ['esp-pa-adc-measure'],
  objectives: [
    'Explain what an ADC conversion result means, in terms of reference voltage, resolution and attenuation.',
    'Configure the ESP-IDF oneshot ADC driver and whichever calibration scheme your chip supports.',
    'Measure the noise of a real ADC input and reduce it by averaging, knowing what the averaging costs you.',
    'Convert a voltage to a temperature for a linear sensor (TMP36) and for a thermistor divider.',
    'Validate a measurement chain one stage at a time against an independent instrument.',
    'Describe how single-wire digital temperature sensors differ, and say when you would choose one.',
  ],
  hardware: [
    'ESP32 DevKit and breadboard.',
    '1 × TMP36 analog temperature sensor in the 3-pin TO-92 package. It runs from 3.3 V (its datasheet specifies a 2.7 V to 5.5 V supply) and outputs 10 mV per °C with a 500 mV offset, so 0–50 °C is 0.5–1.0 V: comfortably inside the ADC range and away from both ends.',
    '1 × 100 nF ceramic capacitor across the sensor supply pins, close to the sensor: the standard supply decoupling its datasheet asks for.',
    'Variant B (step 7): 1 × 10 kΩ NTC thermistor with a known B constant, and 1 × 10 kΩ 1 % resistor. Equal values put the junction at half the supply at 25 °C, where the divider is most sensitive.',
    '3 jumper wires. Keep the wire to the ADC pin short.',
    'Multimeter. It is the reference instrument for this project.',
  ],
  software: ['ESP-IDF v6.1; copy the project skeleton to `p4_adc`.'],
  background: [
    `## What the ADC gives you

So far every pin has been a 0 or a 1. A temperature sensor gives you a voltage that can be anywhere in between, and to read it you need an **analog-to-digital converter** (ADC). It compares the pin voltage with a reference voltage and returns an integer.

A 12-bit ADC returns a number from 0 to 4095, which we call the **code** or the **count**. In an ideal converter, \`code = V_in / V_fullscale × 4095\`.

The ESP32's converter falls short of that ideal in three ways, and this project deals with each of them:

- **Range.** The ADC's own reference is 1100 mV by design. To measure higher voltages, an input **attenuator** is switched in, which scales the signal down before it's converted. The attenuation setting (0, 2.5, 6 or 12 dB) selects the usable input range. For the original ESP32 the datasheet (v5.3, Table 4-4) gives these *effective measurement ranges*: 100 to 950 mV at 0 dB, 100 to 1250 mV at 2.5 dB, 150 to 1750 mV at 6 dB and 150 to 2450 mV at 12 dB. Look at what that means: even the widest setting doesn't reach the top 850 mV of a 3.3 V signal, and no setting is accurate in the bottom 100 to 150 mV. Other chips have other ranges, and the ESP-IDF ADC calibration documentation lists them.
- **Chip-to-chip variation.** The reference differs from one individual chip to the next. Espressif measures it at the factory and stores correction data in **eFuse** (one-time-programmable memory inside the chip). The **calibration** driver (\`adc_cali\`) uses that data to turn a raw code into millivolts. The original ESP32 uses a "line fitting" scheme, and the S3 and C3 use "curve fitting". The code below selects whichever one exists.
- **Noise.** Convert a steady voltage several times in a row and the results differ by several counts, and by more when the radio is active. You'll measure this yourself.`,
    {
      t: 'widget',
      name: 'adc-lab',
      props: { bits: 12, vref: 3.3 },
      caption: 'This shows quantisation in an ideal ADC: how a voltage becomes a code, and how big one step is.',
    },
    `## Two kinds of analog temperature sensor

A **TMP36** is an integrated circuit whose output voltage rises in a straight line with temperature: 500 mV at 0 °C, plus 10 mV per degree. At 25 °C, for example, that's 750 mV. Turning the voltage back into a temperature takes one subtraction.

Before you rely on those figures, confirm them. The scale factor, the offset and the accuracy are in the specifications table of the Analog Devices TMP35/TMP36/TMP37 datasheet, and the pin order is in its pin-configuration drawing.

A **thermistor** is a resistor whose value changes steeply with temperature. The kind used here is an **NTC** (negative temperature coefficient), which means its resistance falls as the temperature rises. You put it in a voltage divider and measure the voltage at the junction.

A thermistor is cheap and sensitive, but it's non-linear, so the conversion is harder. You use the B-parameter equation, \`1/T = 1/T₀ + ln(R/R₀)/B\`, with T in kelvin.`,
    {
      t: 'callout',
      kind: 'decision',
      md: `**Why GPIO34?** There are two reasons.

First, it belongs to ADC1. On the original ESP32, ADC2 is shared with Wi-Fi, so ADC2 pins stop being usable for measurements when Wi-Fi is on. Use ADC1 for anything you intend to keep.

Second, GPIO34 is input-only. That's no loss for an analog input, and it removes the chance of driving the sensor by mistake.

On an ESP32-S3 or C3, choose a pin from the ADC1 list in the chip's datasheet. The code finds the channel from the GPIO number with \`adc_oneshot_io_to_channel\`, so only the \`#define\` changes.`,
    },
    {
      t: 'callout',
      kind: 'warn',
      md: `Never apply more than the 3.3 V supply to an ADC pin. A sensor or divider powered from 5 V can exceed it. Check the pin's absolute maximum in the datasheet.

${CURRENT_NOTE}`,
    },
  ],
  diagram: [
    {
      t: 'ascii',
      caption:
        'The wiring for variant A (TMP36). Check the pin order against the datasheet drawing. The drawing shows the part looking at the flat face with the leads down, and getting it backwards makes the part very hot.',
      text: String.raw`
From                         To                       Why
---------------------------  -----------------------  ----------------------------------------
TMP36 pin 1 (+Vs)            DevKit 3V3               sensor supply (not 5 V: keeps Vout safe)
TMP36 pin 2 (Vout)           DevKit GPIO34            analog signal, ADC1
TMP36 pin 3 (GND)            DevKit GND               reference for both sensor and ADC
C1 100 nF                    TMP36 pin 1 to pin 3     supply decoupling, right at the sensor

Variant B (thermistor) replaces the TMP36:
DevKit 3V3                   R1 10 kohm, lead A       top of the divider
R1 lead B                    NTC lead A + GPIO34      junction = measured node
NTC lead B                   DevKit GND               bottom of the divider
`,
    },
    {
      t: 'figure',
      svg: P4_FIG,
      caption:
        'On the left, the TMP36 drives GPIO34 directly. On the right is the thermistor alternative: a divider whose junction voltage falls as the temperature rises.',
    },
    {
      t: 'widget',
      name: 'voltage-divider',
      props: { vin: 3.3, r1: 10000, r2: 10000 },
      caption:
        'Here the thermistor is R2. Lower it (as if it were hotter) and raise it (colder), and watch the junction voltage and the ADC reading.',
    },
  ],
  steps: [
    {
      title: 'Check the sensor with a multimeter before any code',
      blocks: [
        `As in the earlier projects, check the hardware before any code is involved. Wire variant A with the Vout wire **not yet** connected to GPIO34. Power the board, and measure DC volts from TMP36 Vout to GND.`,
        {
          t: 'exercise',
          prompt: 'The room is at 22 °C. What voltage should the multimeter show on Vout, in mV?',
          hints: [
            'Two numbers describe a linear sensor: where it starts, and how fast it rises. What are they for this sensor?',
            'The sensor gives 500 mV at 0 °C, plus 10 mV for each degree above that.',
          ],
          answer: { type: 'number', value: 720, tol: 5, unit: 'mV' },
          solution: `Start from the 500 mV offset and add 10 mV for each of the 22 degrees: 500 + 22 × 10 = **720 mV**.

Don't expect exactly that on the meter. Allow for the sensor's stated accuracy and your meter's, and anything from roughly 700 to 740 mV is believable.

To check that the sensor responds, pinch it between two fingers. The reading should climb towards 0.8 V over half a minute.`,
        },
        `**You should see** a voltage between about 0.68 and 0.78 V at ordinary room temperatures, and it should rise when you warm the sensor.

Write the number down. It's the reference for everything the firmware reports from here on. Then connect Vout to GPIO34.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise A.** On another bench, Vout reads far above the expected 0.7 V and the sensor is too hot to touch a few seconds after power-up. What has happened and what should you do first?`,
          hints: [
            "A healthy TMP36 draws microamps, and that can't heat it noticeably. So where is the current coming from?",
            'The part looks nearly symmetrical. Which two pins could have been exchanged?',
          ],
          solution: `The sensor is in **backwards**. That swaps +Vs and GND, and the chip conducts heavily through its internal protection structures. The heat comes from that current.

The first thing to do is remove power, immediately. Then let the part cool, refit it using the datasheet's pin drawing, and re-check the 0.7 V reading.

A part that has been reversed may survive, but you can no longer trust its accuracy. Mark it so that you know which one it is.`,
        },
      ],
    },
    {
      title: 'Read raw codes and look at the noise',
      blocks: [
        {
          t: 'predict',
          q: 'The sensor voltage is steady. The program takes 64 conversions in a row and prints the smallest and largest raw codes. What do you expect the spread (max − min) to be?',
          choices: [
            {
              t: 'Several counts to a few tens of counts',
              ok: true,
              why: 'A real converter picks up noise from its reference, from the sampling switch and from digital activity on the chip. At 12 bits, a spread of a handful to a few dozen codes is normal for this ADC.',
            },
            {
              t: 'Zero: the same voltage always gives the same code',
              why: "That's the ideal model you saw in the simulation. A real converter adds random noise of its own to every sample.",
            },
            {
              t: 'Hundreds of counts, so single readings are useless',
              why: 'A spread that large would point to a fault, such as a floating input or a missing ground. A correctly wired low-impedance source is far quieter.',
            },
          ],
          reveal:
            "Let's turn the spread into degrees. At 12 bits and 12 dB attenuation, one count is a little under 1 mV, and for the TMP36 that's about 0.1 °C. So a spread of 20 counts is a 2 °C jitter in single readings. That's why the next step averages.",
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P4_RAW,
          caption: 'main/main.c, version 1: raw codes and their spread',
        },
        `**You should see** a first line that names the ADC unit and channel for your pin (unit 1, channel 6 for GPIO34 on the original ESP32). After that, once a second, you should see something like \`raw min 842  max 861  mean 851  spread 19\`. Your numbers will differ. Record the typical spread.

Now pull the Vout wire out of GPIO34 and watch. **You should see** the readings wander and the spread grow. This is a floating ADC input, the analog version of the floating button from project 2. Put the wire back.`,
      ],
    },
    {
      title: 'Average, and count the cost',
      blocks: [
        `How do you get a steady number out of noisy samples? You average them. Random noise is as likely to push a sample up as down, so in a mean much of it cancels. The mean of N samples is quieter than one sample by about √N. With sixty-four samples, the jitter drops roughly eightfold.

Modify version 1 to print the **mean** only, and watch how much it moves from line to line. **You should see** successive means differ by only one or two counts.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise B.** To save memory someone changes the accumulator's type. With 64 samples the reported mean is now sometimes negative or nonsensical, although each raw sample is fine. Why? What is the largest number of 12-bit samples this accumulator can sum safely?`,
          code: String.raw`int16_t sum = 0;
for (int i = 0; i < 64; i++) {
    int raw;
    ESP_ERROR_CHECK(adc_oneshot_read(adc, chan, &raw));
    sum += raw;
}
int mean = sum / 64;`,
          hints: [
            "What's the largest value an `int16_t` can hold?",
            "Each sample can be as large as 4095. What's the largest possible sum of 64 of them, and does it fit?",
          ],
          answer: { type: 'number', value: 8, tol: 0, unit: 'samples' },
          solution: `An \`int16_t\` holds at most 32 767. Sixty-four samples of up to 4095 each can sum to 262 080. That doesn't fit, so the accumulator wraps around and the result is garbage.

The largest safe count is ⌊32 767 / 4095⌋ = **8** samples.

The general rule: size an accumulator for the worst case, which is N × the maximum sample. A plain \`int\` (32 bits here) is safe for over half a million 12-bit samples.`,
        },
        `Averaging has costs, and you should know them before you rely on it.

Each conversion takes time. So 64 of them delay the result, and the average can't follow a signal that changes quickly.

Averaging also removes only *random* noise. An offset or a gain error in the converter is the same in every sample, so it passes straight through the mean. Dealing with those is the job of calibration, which comes next.`,
      ],
    },
    {
      title: 'Calibrate: from codes to millivolts',
      blocks: [
        {
          t: 'predict',
          q: 'Using the naive formula mV = raw × 3300 / 4095 on an original ESP32 at 12 dB attenuation, how will the result compare with your multimeter reading of about 720 mV?',
          reveal: `It will usually be off by tens of millivolts, and the error is different on every chip.

The formula makes two assumptions: that the full-scale voltage is exactly 3.3 V, and that the response is a straight line through zero. Neither is true for this converter. And tens of millivolts isn't a small error here, because for a TMP36 it's several degrees.

The calibration driver replaces the naive formula with a correction built from the factory-measured values stored in that chip's eFuse.`,
        },
        `Add the calibration code. For a minute, print the naive conversion and the calibrated one next to each other, and compare both with the multimeter.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P4_FINAL,
          caption: 'main/main.c, version 2: averaged, calibrated, converted to temperature',
        },
        `**You should see** lines such as \`722 mV  ->  22.2 C\`. The millivolt figure should now be much closer to your multimeter than the naive one was, typically within a few tens of millivolts. Write down both figures and the difference between them.

What if you see the warning that no calibration is available? Then the chip has no calibration data in eFuse, which is possible on very old or unusual modules. On the original ESP32, the line-fitting scheme then needs a \`default_vref\` value in its configuration (the design value is 1100 mV), and it returns an error without one. When that happens, this program falls back to the rough formula.`,
      ],
    },
    {
      title: 'Validate the whole chain',
      blocks: [
        `The log now shows a temperature that looks about right. But a reading that looks plausible hasn't been verified yet. The number passes through three stages on its way to the log, so check each stage separately:

1. **Sensor → voltage.** Put the multimeter on Vout, and compare with a room thermometer if you have one.
2. **Voltage → code → millivolts.** Compare the logged mV with the multimeter at three temperatures: at room temperature, then with the sensor warmed between your fingers (about 30 °C at the surface), then cooled with a wrapped ice cube or a cold drink can. Why three points? They show you what kind of error you have. A constant difference is an offset. A difference that grows with voltage is a gain error.
3. **Millivolts → degrees.** Check the arithmetic by hand for one line of the log.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise C.** A colleague writes the conversion with unsigned types. On the bench it works. In a freezer test at −5 °C it reports a temperature of about 429 496 700 °C. Find the bug.`,
          code: String.raw`uint32_t mv = (uint32_t)read_millivolts();     /* 450 mV at -5 C */
uint32_t t10 = mv - 500;                        /* tenths of a degree */
printf("%u.%u C\n", (unsigned)(t10 / 10), (unsigned)(t10 % 10));`,
          hints: [
            'The bench test passed. Which temperatures did the bench never produce?',
            "What's 450 − 500 in unsigned 32-bit arithmetic?",
          ],
          answer: {
            type: 'text',
            accept: ['unsigned', 'underflow', 'wrap', 'signed'],
            nudge: 'Think about the type of the subtraction result when the sensor is below 0 °C.',
          },
          solution: `Below 0 °C the sensor's output is under 500 mV. An unsigned type can't hold a negative number, so \`450u − 500u\` **wraps** round to 4 294 967 246. Divided by 10, that prints as roughly 429 496 724.

Temperatures can be negative, so the value has to be a signed type. The final program uses \`int\`. It also takes care over displaying values between −0.9 and −0.1, where integer division gives 0 and would lose the minus sign.

The wider lesson is about testing. The bench at room temperature never exercised this path. Test conversions at the edges of the range on a PC as well, and don't rely on the bench alone.`,
        },
      ],
    },
    {
      title: 'Explore attenuation',
      blocks: [
        `So far we've used 12 dB attenuation. Is that the right choice for this sensor? In normal conditions the TMP36 never exceeds about 1 V. Yet 12 dB attenuation spreads the 12-bit codes over an input range about three times wider than 2.5 dB does. (The two attenuations differ by 9.5 dB, which is a voltage ratio of 3.) Most of those codes cover voltages the sensor never produces.

Change \`SENSOR_ATTEN\` to \`ADC_ATTEN_DB_2_5\`, re-flash, and compare.

**You should see** the same millivolt value, because calibration accounts for the attenuation. But if you print raw codes, you should see roughly three times as many counts for the same voltage, and a steadier temperature.`,
        {
          t: 'exercise',
          prompt:
            'The ESP32 datasheet gives 100–1250 mV as the effective measurement range at 2.5 dB. What is the highest temperature, in °C, that a TMP36 can report before its output leaves that range?',
          hints: [
            'As the temperature rises, the output voltage rises. Which end of the range does it approach?',
            "Take the voltage at the top of the range and turn it back into a temperature with the sensor's own formula.",
            'T = (V − 500 mV) / (10 mV per °C), with V = 1250 mV.',
          ],
          answer: { type: 'number', value: 75, tol: 0.5, unit: '°C' },
          solution: `The top of the range is 1250 mV. Take off the 500 mV offset and divide by the slope: (1250 − 500) mV / 10 mV per °C = **75 °C**.

What about the other end? The bottom of the range, 100 mV, corresponds to −40 °C, which is the sensor's own lower limit. So 2.5 dB suits a TMP36, unless it has to read above 75 °C.

At 0 dB (100 to 950 mV) the limit would be 45 °C.`,
        },
        {
          t: 'callout',
          kind: 'mistake',
          md: `**Choosing 12 dB "to be safe" for every signal.** The widest range isn't the safe choice it looks like. It gives the coarsest resolution and, on the original ESP32, the worst linearity. Choose the smallest attenuation whose range covers your signal with some margin.`,
        },
      ],
    },
    {
      title: 'Variant B: a thermistor divider',
      blocks: [
        `Replace the TMP36 with the divider (variant B in the wiring table). Set the attenuation back to 12 dB, because at 25 °C the junction sits near 1.65 V, which is above the 2.5 dB range.

The 150 to 2450 mV range limits this divider too. Let's work out where. As the thermistor gets colder its resistance rises, and the junction voltage rises with it. The junction reaches 2450 mV when the thermistor is 10 kΩ × 2450 / 850 ≈ 28.8 kΩ. For a B = 3950 part, that's about 3 °C. Below that temperature, the reading is outside the range the ADC is specified for.`,
        {
          t: 'exercise',
          prompt:
            'At 25 °C the 10 kΩ thermistor and the 10 kΩ fixed resistor are in series across 3.3 V. How much power is dissipated **in the thermistor**, in mW? (This self-heating is an error source.)',
          hints: [
            'The two resistors are in series, so the same current flows through both. Find that current first.',
            'I = 3.3 V / 20 kΩ. Then the power in the thermistor alone is P = I² × R, with R = 10 kΩ.',
          ],
          answer: { type: 'number', value: 0.27, tol: 0.02, unit: 'mW' },
          solution: `The two 10 kΩ resistors in series make 20 kΩ, so the current is I = 3.3 / 20 000 = 165 µA. The power in the thermistor alone is P = (165 µA)² × 10 kΩ ≈ **0.27 mW**.

To turn that into a temperature error, look in the thermistor's datasheet for the dissipation constant, given in mW per °C, and divide the power by it. With typical values the self-heating error is a small fraction of a degree. That's one reason for choosing 10 kΩ parts and not 100 Ω ones.`,
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-checked',
          code: P4_NTC,
          caption: 'The thermistor conversion. Add this function and call it with the result of read_millivolts().',
        },
        `Print the result with \`ESP_LOGI(TAG, "%d mV -> %.1f C", mv, ntc_celsius(mv));\`.

**You should see** three things: a temperature close to the reading the TMP36 gave earlier, a junction voltage that falls when you warm the thermistor, and a much larger change in millivolts per degree than the TMP36 gave.

There are two things to notice about this conversion.

First, the result depends on \`VSUPPLY_MV\`. The divider is powered from the 3.3 V rail, but the ADC measures against its own internal reference. So if the rail is really 3.25 V, you get an error unless you put the measured value in.

Second, the B equation is an approximation. It's good near 25 °C and drifts as you move further away. The thermistor datasheet says how far.`,
      ],
    },
    {
      title: 'Discussion: single-wire digital sensors',
      blocks: [
        `You've now seen how much work an analog sensor leaves to you. The accuracy depends on your ADC, your reference and your wiring.

A digital sensor takes that work away. It does the conversion inside its own package, with its own calibrated reference, and sends you a number. A noisy or inaccurate ADC in the microcontroller no longer matters. Two families of digital sensor use a single data wire:

- **1-Wire devices such as the DS18B20.** There's one open-drain data line with a pull-up resistor, and many sensors can share it. Each sensor has a unique 64-bit ROM code, and every reading carries a CRC (a check value that lets you detect a corrupted reading). The bus master creates precisely timed low pulses, called "time slots", to write and read each bit.
- **DHT-style humidity and temperature sensors.** These use a proprietary single-wire protocol. The sensor answers a start pulse with 40 bits, encoded as pulse widths of tens of microseconds, with a simple checksum.

Both need timing at the microsecond level. A FreeRTOS task with a 10 ms tick can't produce that with delay calls, and interrupts disturb it.

On the ESP32, the usual solution is to let a hardware peripheral generate and capture the waveform. Espressif's RMT peripheral is designed for this. Espressif also publishes 1-Wire bus and DS18B20 driver components in its component registry.

This project doesn't reproduce that code. If you fit one of these sensors, start from the timing diagram in the sensor's datasheet and the README of the component version you actually install, and verify the waveform with a logic analyser.`,
        {
          t: 'callout',
          kind: 'decision',
          md: `**Analog or digital?** Choose analog when you need a fast response or the lowest cost, or when you already have a good ADC.

Choose a digital sensor when accuracy matters more than speed, when the sensor is at the end of a long cable, or when several sensors must share one pin. Project 5 uses a digital sensor on I2C for exactly these reasons.`,
        },
      ],
    },
  ],
  walkthrough: [
    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      code: P4_FINAL,
      caption: 'Version 2 again, with a note on each part',
      explain: [
        {
          lines: at(P4_FINAL, 'static bool cali_init', /^}$/),
          md: "The `#if` picks the calibration scheme at compile time. It tests capability macros that the calibration header defines for each chip.\n\nCurve fitting needs the channel because its correction is per channel, and line fitting doesn't. Both schemes read factory values from eFuse and build a conversion function from them.",
        },
        {
          lines: at(P4_FINAL, 'for (int i = 0; i < SAMPLES', /^ {4}}$/),
          md: "Each call to `adc_oneshot_read` selects the channel in the SAR ADC's multiplexer, starts one conversion, waits for the done flag and returns the code.\n\nOn chips where ADC2 is shared with Wi-Fi, the driver takes a lock here. That's why a read on ADC2 can fail with a timeout while Wi-Fi is busy.",
        },
        {
          lines: at(P4_FINAL, 'int raw_mean'),
          md: 'We average the raw codes first and convert afterwards, and that order is deliberate. The calibration function is applied once, to the best estimate of the code.',
        },
        {
          lines: at(P4_FINAL, 'if (s_cali != NULL)', /^ {4}}$/),
          md: 'If there is a calibration handle, the result is in millivolts at the pin. The fallback is labelled rough because it assumes an ideal converter.',
        },
        {
          lines: at(P4_FINAL, 'static int tmp36_decidegrees', /^}$/),
          md: 'This is all integer arithmetic. The sensor gives 10 mV per degree, so 1 mV is a tenth of a degree, and subtracting the 500 mV offset gives you tenths of a degree directly. There is no floating point, and the value is signed so that it can go below zero.',
        },
        {
          lines: at(P4_FINAL, 'adc_oneshot_io_to_channel'),
          md: "This translates a GPIO number into a (unit, channel) pair using the chip's pin table. Because of it, the program isn't tied to one chip's channel numbering. It returns an error if the pin has no ADC function.",
        },
        {
          lines: at(P4_FINAL, 'const adc_oneshot_unit_init_cfg_t', 'adc_oneshot_new_unit'),
          md: 'This creates the driver instance for that ADC unit and powers up the converter. Only one instance may exist per unit.',
        },
        {
          lines: at(P4_FINAL, 'const adc_oneshot_chan_cfg_t', 'adc_oneshot_config_channel'),
          md: "This stores the attenuation for the channel. The driver writes it to the attenuation field for that pad when it converts.\n\n`ADC_BITWIDTH_DEFAULT` selects the chip's maximum width, which is 12 bits on the ESP32, S3 and C3.",
        },
        {
          lines: at(P4_FINAL, 'int t10 = tmp36', 'ESP_LOGI(TAG, "%d mV'),
          md: 'This splits tenths of a degree into a whole part and a fractional part by hand. The extra minus sign is for values such as −0.4 °C, where the whole part is 0 and would otherwise print without a sign.',
        },
      ],
    },
    `**What happens on the pin.** Configuring the channel also puts the pad into analog mode. Its digital input buffer and pull resistors are disconnected, so that they don't load the signal.

During a conversion, a small sampling capacitor is connected to the pin for a short time, and the source has to charge it. A source with high output impedance can't charge it fully in that time, and you see that as low or noisy readings.

This is why a 10 kΩ divider works, and why a 1 MΩ divider needs a buffer amplifier or a capacitor at the pin.`,
  ],
  testing: [
    `Work through these checks in order. Each one says how to make the observation and what you should see.

| Check | How | You should see |
|---|---|---|
| Sensor alone | DC volts from Vout to GND, GPIO34 disconnected | 0.68 to 0.78 V at room temperature |
| Sensor loaded | Same, with GPIO34 connected and the program running | no change (within 1 to 2 mV); a drop means the pin is not in analog mode or is the wrong pin |
| Noise | Version 1 | spread of several to a few tens of counts |
| Averaging | Mean of 64 | line-to-line change of 1 to 2 counts |
| Calibration | Logged mV against the multimeter at three temperatures | agreement within a few tens of mV (the datasheet quotes about ±6 % chip-to-chip spread before calibration); note whether the difference is constant |
| Direction | Warm the sensor | TMP36: mV and °C rise. Thermistor: mV fall, °C rise |
| Floating input | Pull the signal wire | readings wander; spread grows |
| Supply | DC volts from 3V3 to GND | your actual rail voltage; use it for \`VSUPPLY_MV\` in variant B |

There's nothing digital to capture here, so a logic analyser doesn't help. The multimeter is the right instrument for this project.

If you have an oscilloscope, look at Vout with AC coupling at a few mV per division. You'll see noise that the meter averages away.`,
    {
      t: 'callout',
      kind: 'hw',
      md: `When you report a result, state it honestly: "22.2 °C, with a combined uncertainty I estimate at about ±2 °C from the sensor's datasheet accuracy plus my measured ADC error". A number with no uncertainty attached isn't a measurement.`,
    },
  ],
  troubleshooting: [
    {
      symptom: 'The reading is 0 or a few counts',
      cause: "The signal wire is on the wrong pin, the sensor isn't powered, or the sensor's ground is missing.",
      fix: 'Measure Vout with the multimeter at the DevKit pin and not at the sensor, so that the measurement includes the wire.',
    },
    {
      symptom: 'The reading is stuck at 4095',
      cause:
        'The input is above the range for the attenuation you chose. Either the sensor or divider is powered from 5 V, or you are using 0 dB attenuation with a signal above about 1 V.',
      fix: 'Power the sensor from 3.3 V, and choose an attenuation whose range covers the signal.',
    },
    {
      symptom: 'The temperature is several degrees wrong, but stable',
      cause:
        "You are using the naive raw-to-voltage formula, or calibration is missing, or (in the thermistor variant) `VSUPPLY_MV` or the resistor values don't match reality.",
      fix: 'Use `adc_cali`. Then compare the logged mV with the multimeter to find which stage is wrong.',
    },
    {
      symptom: 'Readings jump by tens of millivolts',
      cause:
        'The signal wire is long and unshielded, the decoupling capacitor is missing, or Wi-Fi transmissions are getting in.',
      fix: 'Shorten the wire and fit C1 at the sensor. Average more samples. If it matters, sample between radio bursts.',
    },
    {
      symptom: '`adc_oneshot_read` returns a timeout error',
      cause: 'You are reading an ADC2 pin while Wi-Fi is using ADC2.',
      fix: 'Move the signal to an ADC1 pin.',
    },
    {
      symptom: '`adc_oneshot_io_to_channel` fails',
      cause: 'The GPIO you chose has no ADC function on this chip.',
      fix: "Pick a pin from the ADC channel table in the chip's datasheet.",
    },
    {
      symptom: 'The sensor is hot',
      cause: 'The TMP36 is in backwards.',
      fix: 'Power off at once, then refit it using the pin drawing in the datasheet.',
    },
    {
      symptom: 'The thermistor result drifts upward over the first minute',
      cause: 'The thermistor is heating itself, or it is picking up heat from the nearby regulator and ESP32 module.',
      fix: 'Use higher resistances, power the divider only while you measure, and move the sensor away from the board.',
    },
  ],
  challenge: `**A thermostat you would trust.** This one is yours to work out, and no solution is given.

1. Read the temperature once a second. Switch the LED on GPIO18 (standing in for a heater) on below a set-point and off above it, with **hysteresis** so that noise near the set-point can't make the output chatter. Hysteresis here means separate switch-on and switch-off temperatures with a gap between them. Choose the width of that gap from the noise you measured, and justify it.
2. Detect and report sensor faults. An open circuit, a short to ground and a short to 3.3 V each produce a voltage outside the plausible range. Decide what the "heater" must do in each case, and why.
3. Replace the simple mean with a method that also rejects a single wild sample (a median of several means, for example). Demonstrate it by touching the input briefly with a jumper to 3V3 through a 10 kΩ resistor.
4. In your notebook, list every error source between the air temperature and the number in your log, with an estimate for each, and say which one dominates.`,
  quiz: [
    {
      kind: 'concept',
      q: 'An ideal 12-bit ADC has a 3.3 V full scale. Roughly what temperature change does one count represent for a TMP36?',
      choices: [
        {
          t: 'About 0.08 °C',
          ok: true,
          why: "One count is 3300 mV / 4095 ≈ 0.81 mV. The sensor gives 10 mV per degree, so one count is about 0.08 °C. That tells you resolution isn't what limits this measurement. Noise and accuracy are.",
        },
        {
          t: 'About 0.80 °C',
          why: 'One count is about 0.8 mV, and the sensor moves 10 mV for each degree. So a single count is a much smaller temperature step than that.',
        },
        {
          t: 'About 8.0 °C',
          why: "That would make a 12-bit converter useless for temperature. Work out the millivolts per count first, then divide by the sensor's millivolts per degree.",
        },
      ],
    },
    {
      kind: 'code',
      q: 'What is wrong with this averaging code, given 12-bit samples?',
      code: String.raw`uint16_t sum = 0;
for (int i = 0; i < 32; i++) { int raw; adc_oneshot_read(adc, chan, &raw); sum += raw; }
int mean = sum / 32;`,
      choices: [
        {
          t: 'The sum can reach 131 040, which overflows the 16-bit accumulator',
          ok: true,
          why: '32 × 4095 = 131 040, but a `uint16_t` holds at most 65 535. The code works for low readings and fails for high ones, which makes the bug easy to miss on the bench.',
        },
        {
          t: 'Dividing by 32 with integer arithmetic throws away too much of the precision',
          why: 'Dividing by 32 loses a fraction of one count, which is far below the noise. Look at the range the accumulator has to cover.',
        },
        {
          t: 'The ADC cannot be read 32 times in a row without a pause',
          why: 'You can read it as often as you like. The problem is in the arithmetic that follows.',
        },
      ],
    },
    {
      kind: 'circuit',
      q: 'In the thermistor divider (10 kΩ fixed resistor on top, NTC to ground), the junction reads 1.10 V with a 3.30 V supply. What is the thermistor resistance?',
      choices: [
        {
          t: '5 kΩ',
          ok: true,
          why: "R = R_fixed × V / (V_s − V) = 10 kΩ × 1.10 / 2.20 = 5 kΩ. That's lower than its value at 25 °C, so the thermistor is warmer than 25 °C.",
        },
        {
          t: '20 kΩ',
          why: "That's the ratio upside down. Check which resistor the measured voltage is across: the junction voltage is the voltage across the thermistor.",
        },
        {
          t: '3.3 kΩ',
          why: "That's 10 kΩ × 1.1 / 3.3, which puts the whole supply in the denominator. The denominator should be the voltage across the fixed resistor.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'What would happen if this project used GPIO25 (an ADC2 pin on the original ESP32) and the firmware later enabled Wi-Fi?',
      choices: [
        {
          t: 'ADC reads could fail or time out, because the Wi-Fi driver also uses that converter',
          ok: true,
          why: 'On the original ESP32 the Wi-Fi driver needs ADC2, and the oneshot driver arbitrates between the two users. If a design will ever use the radio, put its analog inputs on ADC1.',
        },
        {
          t: 'Nothing would change, because the ADC and the radio are independent peripherals',
          why: 'On this chip they share hardware. The GPIO documentation for the original ESP32 says so explicitly.',
        },
        {
          t: 'Wi-Fi would fail to start, because the application already owns the converter',
          why: "Wi-Fi takes priority over the application's reads of that converter. Think about which side loses.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'Averaging 64 samples made the reading steady, but it is still 3 °C higher than a reference thermometer at every temperature. What does that tell you?',
      choices: [
        {
          t: 'There is a systematic offset, which averaging cannot remove',
          ok: true,
          why: "Averaging only reduces random scatter. A constant difference comes from the sensor's offset, the ADC's offset, or self-heating. You have to find it stage by stage and correct it.",
        },
        {
          t: 'More samples are needed: averaging 256 instead of 64 would close the gap',
          why: "More samples narrow the scatter around the same wrong value. The mean itself wouldn't move.",
        },
        {
          t: 'The ADC resolution is too low to resolve the last few degrees',
          why: 'One count is under a tenth of a degree. A 3 °C error is about 40 counts, which is far too big to be a resolution effect.',
        },
      ],
    },
    {
      kind: 'arch',
      q: 'A sensor must sit at the end of a 10 m cable in a noisy plant room and report temperature to within 0.5 °C. Which approach is the better starting point?',
      choices: [
        {
          t: 'A digital sensor that converts at the sensing point and sends numbers with a checksum',
          ok: true,
          why: "Analog signals at the millivolt level pick up noise and lose accuracy over a long cable. A digital sensor's reading isn't affected by cable noise as long as the bits arrive, and a CRC tells you when they don't.",
        },
        {
          t: 'A TMP36 on the cable, with much heavier averaging of the ADC readings in firmware',
          why: "Averaging helps with random noise. It doesn't help with mains pickup, ground offsets along the cable, or the ADC's own inaccuracy.",
        },
        {
          t: 'A thermistor on the cable, with a larger fixed resistor to raise the signal level',
          why: "A node with higher impedance picks up more noise, and the conversion still depends on the MCU's ADC.",
        },
      ],
    },
  ],
};

/* =====================================================================================
 * Project 5: I2C sensor integration (BME280, register-level driver)
 * ===================================================================================== */
const P5_SCAN = String.raw`#include <stdio.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/i2c_master.h"
#include "esp_err.h"
#include "esp_log.h"

#define I2C_SDA_GPIO 21
#define I2C_SCL_GPIO 22

static const char *TAG = "p5";

void app_main(void)
{
    const i2c_master_bus_config_t bus_cfg = {
        .i2c_port          = I2C_NUM_0,
        .sda_io_num        = I2C_SDA_GPIO,
        .scl_io_num        = I2C_SCL_GPIO,
        .clk_source        = I2C_CLK_SRC_DEFAULT,
        .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    i2c_master_bus_handle_t bus;
    ESP_ERROR_CHECK(i2c_new_master_bus(&bus_cfg, &bus));

    while (1) {
        int found = 0;
        for (uint16_t addr = 0x08; addr < 0x78; addr++) {
            if (i2c_master_probe(bus, addr, 50) == ESP_OK) {
                ESP_LOGI(TAG, "device answers at 0x%02X", (unsigned)addr);
                found++;
            }
        }
        ESP_LOGI(TAG, "scan complete: %d device(s)", found);
        vTaskDelay(pdMS_TO_TICKS(3000));
    }
}`;

const P5_ID = String.raw`    /* after i2c_new_master_bus(), instead of the scan loop */
    const i2c_device_config_t dev_cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address  = 0x76,              /* the address YOUR scan reported */
        .scl_speed_hz    = 100000,
    };
    i2c_master_dev_handle_t dev;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev_cfg, &dev));

    const uint8_t reg = 0xD0;                 /* "id" register */
    uint8_t id = 0;
    ESP_ERROR_CHECK(i2c_master_transmit_receive(dev, &reg, 1, &id, 1, 100));
    ESP_LOGI(TAG, "chip id 0x%02X", (unsigned)id);`;

const P5_HOST = String.raw`#include <stdint.h>
#include <stdio.h>

typedef struct { uint16_t t1; int16_t t2; int16_t t3; } bme280_cal_t;

/* Returns temperature in hundredths of a degree Celsius. */
static int32_t bme280_temp_centi(int32_t adc_t, const bme280_cal_t *c)
{
    int32_t var1 = (((adc_t >> 3) - ((int32_t)c->t1 << 1)) * (int32_t)c->t2) >> 11;
    int32_t d    = (adc_t >> 4) - (int32_t)c->t1;
    int32_t var2 = (((d * d) >> 12) * (int32_t)c->t3) >> 14;
    int32_t t_fine = var1 + var2;
    return (t_fine * 5 + 128) >> 8;
}

int main(void)
{
    /* Known input -> known output: the numbers of the calculation example in Bosch's BMP280 datasheet,
       which uses this same temperature formula. Confirm them in your own copy. */
    const bme280_cal_t cal = { .t1 = 27504, .t2 = 26435, .t3 = -1000 };
    const uint8_t raw[3] = { 0x7E, 0xED, 0x00 };            /* temp_msb, temp_lsb, temp_xlsb */
    int32_t adc_t = ((int32_t)raw[0] << 12) | ((int32_t)raw[1] << 4) | (raw[2] >> 4);
    int32_t t = bme280_temp_centi(adc_t, &cal);
    printf("adc_t=%d  T=%d.%02d C\n", (int)adc_t, (int)(t / 100), (int)(t % 100));
    return t == 2508 ? 0 : 1;
}`;

const P5_FINAL = String.raw`#include <stdio.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/i2c_master.h"
#include "esp_err.h"
#include "esp_log.h"

#define I2C_SDA_GPIO   21
#define I2C_SCL_GPIO   22
#define I2C_FREQ_HZ    100000
#define I2C_TIMEOUT_MS 100

#define BME280_ADDR        0x76     /* 0x77 if the board ties SDO high */
#define BME280_REG_CALIB_T 0x88     /* dig_T1..dig_T3, 6 bytes, little-endian */
#define BME280_REG_ID      0xD0
#define BME280_REG_RESET   0xE0
#define BME280_REG_CTRL_HUM  0xF2
#define BME280_REG_STATUS  0xF3
#define BME280_REG_CTRL_MEAS 0xF4
#define BME280_REG_DATA    0xF7     /* press[3], temp[3], hum[2] */

#define BME280_ID_VALUE    0x60
#define BME280_RESET_CMD   0xB6
#define STATUS_MEASURING   (1U << 3)
#define STATUS_IM_UPDATE   (1U << 0)
#define OSRS_X1            1U
#define MODE_FORCED        1U

typedef struct { uint16_t t1; int16_t t2; int16_t t3; } bme280_cal_t;

static const char *TAG = "p5";
static i2c_master_dev_handle_t s_dev;
static bme280_cal_t s_cal;

static esp_err_t reg_read(uint8_t reg, uint8_t *buf, size_t len)
{
    return i2c_master_transmit_receive(s_dev, &reg, 1, buf, len, I2C_TIMEOUT_MS);
}

static esp_err_t reg_write(uint8_t reg, uint8_t value)
{
    const uint8_t frame[2] = { reg, value };
    return i2c_master_transmit(s_dev, frame, sizeof(frame), I2C_TIMEOUT_MS);
}

/* Poll the status register until the given bits are clear. */
static esp_err_t wait_status_clear(uint8_t mask)
{
    for (int i = 0; i < 50; i++) {
        vTaskDelay(pdMS_TO_TICKS(10));
        uint8_t status;
        esp_err_t err = reg_read(BME280_REG_STATUS, &status, 1);
        if (err != ESP_OK) return err;
        if ((status & mask) == 0) return ESP_OK;
    }
    return ESP_ERR_TIMEOUT;
}

static int32_t bme280_temp_centi(int32_t adc_t, const bme280_cal_t *c)
{
    int32_t var1 = (((adc_t >> 3) - ((int32_t)c->t1 << 1)) * (int32_t)c->t2) >> 11;
    int32_t d    = (adc_t >> 4) - (int32_t)c->t1;
    int32_t var2 = (((d * d) >> 12) * (int32_t)c->t3) >> 14;
    int32_t t_fine = var1 + var2;
    return (t_fine * 5 + 128) >> 8;
}

static esp_err_t bme280_init(void)
{
    uint8_t id;
    esp_err_t err = reg_read(BME280_REG_ID, &id, 1);
    if (err != ESP_OK) return err;
    if (id != BME280_ID_VALUE) {
        ESP_LOGE(TAG, "unexpected chip id 0x%02X", (unsigned)id);
        return ESP_ERR_NOT_FOUND;
    }

    err = reg_write(BME280_REG_RESET, BME280_RESET_CMD);
    if (err != ESP_OK) return err;
    err = wait_status_clear(STATUS_IM_UPDATE);        /* calibration copied from NVM */
    if (err != ESP_OK) return err;

    uint8_t c[6];
    err = reg_read(BME280_REG_CALIB_T, c, sizeof(c));
    if (err != ESP_OK) return err;
    s_cal.t1 = (uint16_t)(c[0] | (c[1] << 8));
    s_cal.t2 = (int16_t)(c[2] | (c[3] << 8));
    s_cal.t3 = (int16_t)(c[4] | (c[5] << 8));
    ESP_LOGI(TAG, "dig_T1=%u dig_T2=%d dig_T3=%d", (unsigned)s_cal.t1, (int)s_cal.t2, (int)s_cal.t3);

    return reg_write(BME280_REG_CTRL_HUM, OSRS_X1);   /* takes effect at the next ctrl_meas write */
}

static esp_err_t bme280_measure(int32_t *adc_t, int32_t *adc_p, int32_t *adc_h)
{
    /* osrs_t = x1 (bits 7:5), osrs_p = x1 (bits 4:2), mode = forced (bits 1:0) */
    esp_err_t err = reg_write(BME280_REG_CTRL_MEAS, (OSRS_X1 << 5) | (OSRS_X1 << 2) | MODE_FORCED);
    if (err != ESP_OK) return err;
    err = wait_status_clear(STATUS_MEASURING);
    if (err != ESP_OK) return err;

    uint8_t d[8];
    err = reg_read(BME280_REG_DATA, d, sizeof(d));    /* one burst: a consistent set */
    if (err != ESP_OK) return err;
    *adc_p = ((int32_t)d[0] << 12) | ((int32_t)d[1] << 4) | (d[2] >> 4);
    *adc_t = ((int32_t)d[3] << 12) | ((int32_t)d[4] << 4) | (d[5] >> 4);
    *adc_h = ((int32_t)d[6] << 8)  |  (int32_t)d[7];
    return ESP_OK;
}

void app_main(void)
{
    const i2c_master_bus_config_t bus_cfg = {
        .i2c_port          = I2C_NUM_0,
        .sda_io_num        = I2C_SDA_GPIO,
        .scl_io_num        = I2C_SCL_GPIO,
        .clk_source        = I2C_CLK_SRC_DEFAULT,
        .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    i2c_master_bus_handle_t bus;
    ESP_ERROR_CHECK(i2c_new_master_bus(&bus_cfg, &bus));

    const i2c_device_config_t dev_cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address  = BME280_ADDR,
        .scl_speed_hz    = I2C_FREQ_HZ,
    };
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev_cfg, &s_dev));

    ESP_ERROR_CHECK(bme280_init());

    while (1) {
        int32_t adc_t, adc_p, adc_h;
        esp_err_t err = bme280_measure(&adc_t, &adc_p, &adc_h);
        if (err == ESP_OK) {
            int t = (int)bme280_temp_centi(adc_t, &s_cal);
            ESP_LOGI(TAG, "T = %d.%02d C   (raw T 0x%05X, raw P 0x%05X, raw H 0x%04X)",
                     t / 100, (t < 0 ? -t : t) % 100, (unsigned)adc_t, (unsigned)adc_p, (unsigned)adc_h);
        } else {
            ESP_LOGW(TAG, "measurement failed: %s", esp_err_to_name(err));
        }
        vTaskDelay(pdMS_TO_TICKS(2000));
    }
}`;

const P5_FIG =
  sch.open(520, 250, 'Schematic: ESP32 connected to a BME280 over I2C with pull-up resistors on SDA and SCL') +
  sch.box(20, 14, 130, 206, 'ESP32 DevKit', [
    [55, '3V3'],
    [115, 'GPIO21 SDA'],
    [150, 'GPIO22 SCL'],
    [200, 'GND'],
  ]) +
  sch.box(
    382,
    14,
    110,
    206,
    'BME280 board',
    [
      [55, 'VIN'],
      [115, 'SDA'],
      [150, 'SCL'],
      [200, 'GND'],
    ],
    'l',
  ) +
  sch.wire('162,55 370,55', 'stroke="var(--sig3)"') +
  sch.wire('162,200 370,200') +
  sch.wire('162,115 370,115', 'stroke="var(--sig1)"') +
  sch.wire('162,150 370,150', 'stroke="var(--sig2)"') +
  sch.dot(225, 55) +
  sch.resV(225, 55, 'Rp', -12) +
  sch.wire('225,105 225,115') +
  sch.dot(225, 115) +
  sch.dot(295, 55) +
  sch.resV(295, 55, 'Rp', -12) +
  sch.wire('295,105 295,150') +
  sch.dot(295, 150) +
  sch.txt(266, 242, 'Rp = 4.7 kΩ each (omit if the board already has pull-ups)', 'middle', 'font-size="10"') +
  sch.gnd(340, 200) +
  sch.dot(340, 200) +
  sch.close;

const p5: Lab = {
  id: 'esp-p5',
  title: 'Project 5: I2C sensor integration',
  kind: 'Project',
  minutes: 240,
  summary:
    "You'll bring up a BME280 in stages. You scan the bus, read the sensor's identity register, then write a register-level driver from the datasheet, and you prove the arithmetic on your PC before you trust a reading.",
  skills: ['esp-pa-i2c-bringup', 'esp-pa-datasheet-driver'],
  objectives: [
    'Wire an I2C device with correct pull-ups, and explain what the pull-ups do.',
    'Bring up a new device in stages (bus scan, identity register, configuration, data), where each stage proves something specific.',
    "Read a datasheet's register map and turn it into named constants and two small access functions.",
    'Explain what a register read looks like on the wire: start, address + write, register pointer, repeated start, address + read, data, NACK, stop.',
    'Assemble multi-byte raw values with the correct byte order and signedness, and apply a compensation formula to them.',
    'Test conversion code on a PC with known inputs before you run it on the target.',
  ],
  hardware: [
    'ESP32 DevKit and breadboard.',
    '1 × BME280 breakout board (temperature, pressure, humidity) with header pins. Buy one whose listing or silkscreen states its supply voltage. Boards marked 3.3 V connect directly; boards with a regulator and level shifter marked "5 V" usually also accept 3.3 V on VIN, but check the seller\'s schematic. Many boards sold as BME280 carry a BMP280 (no humidity); step 3 detects that.',
    '2 × 4.7 kΩ resistors for the SDA and SCL pull-ups, unless the breakout already has them (most do; look for two small resistors marked 472 or 103 near the header, or measure SDA to VIN with the board unpowered).',
    '4 jumper wires, kept under about 20 cm.',
    'A printed or on-screen copy of the Bosch BME280 datasheet. You will need three sections by name: *Memory map*, *Register description*, and *Compensation formulas* (including the trimming-parameter table).',
    'Multimeter. A logic analyser with an I2C decoder is strongly recommended for this project.',
  ],
  software: [
    'ESP-IDF v6.1; copy the project skeleton to `p5_i2c`.',
    'A C compiler on your PC (gcc or clang) for the host-side test in step 5.',
    "PulseView (sigrok) or your analyser's software, if you have a logic analyser.",
  ],
  background: [
    `## How the I2C bus works, briefly

I2C uses two wires, **SDA** (data) and **SCL** (clock), and every device on the bus shares them.

How can several devices share one wire without fighting over it? No device ever drives a line high. Each one can only pull the line low or let go of it, and a **pull-up resistor** on each line returns it to 3.3 V when everyone has let go. That's what makes sharing safe. It's also why a missing pull-up means a dead bus: with no pull-up, nothing ever makes the line high.

A transaction goes like this. The **controller** (here the ESP32) starts with a START condition, then sends a 7-bit device address and a read/write bit. The device that has that address answers by pulling SDA low for one clock, which is called an **ACK** (acknowledge). Bytes follow, each one acknowledged, until the controller ends with a STOP.

## How a sensor presents itself: registers

Almost every I2C sensor presents itself as a small array of 8-bit **registers**, each with its own address. Talking to the sensor means reading and writing those registers.

To write a register, you send \`[register address, value]\`.

Reading takes two phases. First you write the register address, which sets the device's internal pointer. Then you issue a **repeated start** (a new START without a STOP in between) and read. The pointer increments after each byte, so you can read several consecutive registers in one burst.

The datasheet's memory map is the list of those registers. Writing a driver means turning that table into code.`,
    {
      t: 'widget',
      name: 'i2c-visualizer',
      props: { device: 'tmp102' },
      caption:
        'Step through a register read on a simulated sensor: start, address, ACK, register pointer, repeated start, data, NACK, stop. When you have followed that, switch on the missing-pull-up fault and see what changes.',
    },
    `## What this project gives you, and what you have to look up

The code uses the BME280 facts in the table below. Confirm each one in your own copy of the datasheet as you meet it. Finding them is part of the exercise.

| Fact | Value | Datasheet section |
|---|---|---|
| I2C address | 0x76 with SDO low, 0x77 with SDO high | I2C interface |
| \`id\` register | address 0xD0, reads 0x60 (a BMP280 reads 0x58) | Memory map, Register description |
| \`reset\` register | address 0xE0, write 0xB6 to reset | Register description |
| \`ctrl_hum\` | 0xF2; humidity oversampling in bits 2:0; applied on the next write to \`ctrl_meas\` | Register description |
| \`status\` | 0xF3; bit 3 = measuring, bit 0 = im_update | Register description |
| \`ctrl_meas\` | 0xF4; osrs_t bits 7:5, osrs_p bits 4:2, mode bits 1:0 (00 sleep, 01 forced, 11 normal) | Register description |
| Data | 0xF7 to 0xFE: pressure msb/lsb/xlsb, temperature msb/lsb/xlsb, humidity msb/lsb | Memory map |
| Temperature trimming | dig_T1 (unsigned 16-bit) at 0x88, dig_T2 and dig_T3 (signed 16-bit) at 0x8A and 0x8C, least significant byte first | Trimming parameter readout |

Everything else is left for you to take from the datasheet, on purpose: the pressure and humidity trimming addresses and formulas, the measurement times, the IIR filter and standby settings, and the electrical limits.`,
    {
      t: 'callout',
      kind: 'decision',
      md: `**Why write the driver by hand when libraries exist?** Because in security and competition work you'll meet devices with no library, libraries with bugs, and code you have to audit. Reading a register map and checking a transaction on the wire are the skills that carry over to all of those.

Once you can do that, using a vendor driver becomes an informed choice. Bosch publishes one, and it's a good reference to compare yours against.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      md: `**Why these pins and this speed?** GPIO21 and GPIO22 are the conventional I2C pins on ESP32 DevKits. They aren't strapping pins, and they're free. In fact any two free GPIOs work, because the I2C signals are routed through the GPIO matrix.

100 kHz (standard mode) is the most forgiving speed for breadboard wiring. Move to 400 kHz only after everything works and your pull-ups are strong enough.`,
    },
    `${PORTING}

For I2C, any two free pins that are not strapping, flash or USB pins will do.`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption:
        'The wiring. Pin names vary from one breakout to another: VIN may be labelled VCC or 3V3, and SCL/SDA may be labelled SCK/SDI.',
      text: String.raw`
From                    To                       Why
----------------------  -----------------------  ---------------------------------------------
DevKit 3V3              BME280 VIN (VCC)         supply; keeps SDA/SCL pulled to 3.3 V, not 5 V
DevKit GND              BME280 GND               common reference
DevKit GPIO21           BME280 SDA (SDI)         data, open-drain, bidirectional
DevKit GPIO22           BME280 SCL (SCK)         clock, driven by the ESP32
Rp 4.7 kohm             SDA to 3V3               pull-up  } omit both if the breakout
Rp 4.7 kohm             SCL to 3V3               pull-up  } already has pull-ups fitted
(if present) CSB        3V3 or leave as fitted   CSB high selects I2C rather than SPI
(if present) SDO        GND -> address 0x76      3V3 would give 0x77; do not leave it floating
`,
    },
    {
      t: 'figure',
      svg: P5_FIG,
      caption:
        "Both lines idle high through the pull-ups, and either end can only pull a line low. The breakout's CSB and SDO pins, where it has them, aren't drawn. See the last two rows of the table for those.",
    },
    {
      t: 'widget',
      name: 'i2c-visualizer',
      props: { device: 'scan' },
      caption:
        'This is what a bus scan looks like on the wire: an address byte, and then either an ACK from a device that exists or a NACK, which is what silence looks like.',
    },
  ],
  steps: [
    {
      title: 'Wire it and check the idle bus with a multimeter',
      blocks: [
        `Wire the four connections with USB unplugged. Then power up with **no firmware change**. Whatever is on the board is fine, as long as it doesn't drive GPIO21/22. Now measure:

- VIN to GND at the sensor header: 3.3 V.
- SDA to GND and SCL to GND: **both close to 3.3 V**.

The second check is the pull-ups at work. With nothing transmitting, both lines should rest high.`,
        {
          t: 'predict',
          q: 'You measure SDA at 3.3 V but SCL at about 0.3 V and drifting. Nothing is transmitting. What is the most likely cause?',
          choices: [
            {
              t: 'SCL has no working pull-up, so nothing is holding the line high',
              ok: true,
              why: 'An idle I2C line is held high only by its pull-up. A low, drifting voltage means nothing is pulling the line anywhere, so either the breakout has no pull-up or the external resistor is in the wrong row. Until both lines idle high, no communication is possible.',
            },
            {
              t: 'The sensor is stretching the clock, holding SCL low while it finishes a conversion',
              why: 'A device that stretches the clock holds SCL firmly at 0 V, and only during a transaction. Here nothing has addressed the sensor, and the voltage is drifting, which a held line would not do.',
            },
            {
              t: 'This is normal: SCL rests low and goes high only while a transfer is in progress',
              why: "It's the other way round. Both lines rest high and are pulled low to signal. The START condition is defined as SDA falling while SCL is high.",
            },
          ],
          reveal:
            'Checking the idle levels takes ten seconds, and it rules out the most common I2C fault before any code runs.',
        },
        {
          t: 'exercise',
          prompt:
            'With VDD = 3.3 V and a 4.7 kΩ pull-up, how much current flows through the resistor while a device holds the line low (assume the low level is 0 V)? Answer in mA.',
          hints: [
            'One end of the resistor is at 3.3 V and the other is held at 0 V. What is the voltage across it?',
            "Apply Ohm's law across the pull-up: I = 3.3 V / 4.7 kΩ.",
          ],
          answer: { type: 'number', value: 0.7, tol: 0.03, unit: 'mA' },
          solution: `The full supply is across the resistor, so the current is 3.3 V / 4700 Ω ≈ **0.70 mA**.

Is that a current a device can handle? The I2C specification requires every device to sink at least 3 mA in standard mode, so 4.7 kΩ is comfortably within reach.

The same 3 mA figure explains how small a pull-up can be: about (3.3 − 0.4) V / 3 mA ≈ 1 kΩ. How large it can be is set by speed, because the pull-up has to charge the bus capacitance within the allowed rise time.`,
        },
      ],
    },
    {
      title: 'Scan the bus',
      blocks: [
        `The first thing to ask a new bus is "is anybody there?". A **scan** does that. It addresses every possible device in turn and records which addresses are acknowledged.

A scan needs no knowledge of the sensor at all. So if it fails, the cause can only be wiring, power or pull-ups, and that's what makes it a good first stage.`,
        { t: 'code', lang: 'c', status: 'idf-built', code: P5_SCAN, caption: 'main/main.c, version 1: bus scan' },
        `**You should see** \`device answers at 0x76\` (or \`0x77\`) and \`scan complete: 1 device(s)\`, repeated every three seconds. Note the address.

Now check that the scan can fail. Unplug the SDA jumper. The next scan should find nothing, and the driver may log timeout errors. Plug the jumper back in.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise A.** A scan finds no devices. The multimeter shows VIN = 3.3 V, SDA idle at 3.3 V, SCL idle at 3.3 V, and continuity from each DevKit pin to the breakout header. A logic analyser shows clock pulses on the wire connected to the breakout's **SDA** pin and data on the wire to its **SCL** pin. What is wrong?`,
          hints: [
            "Both lines idle high. What is it about them that a multimeter can't tell apart?",
            'Which of the two signals should have the regular pulses, and which pin is it arriving at?',
          ],
          answer: {
            type: 'text',
            accept: ['swap', 'cross', 'revers', 'exchang'],
            nudge: 'Compare which signal is on which sensor pin with the wiring table.',
          },
          solution: `SDA and SCL are **swapped**.

Everything a multimeter can check is fine. Both lines idle high and both are continuous, and that's why this fault survives a static inspection. A meter can't tell you which signal is on which wire.

From the sensor's side, the "clock" it sees changes at irregular times, so it never recognises its address. The fix is to swap the two jumpers at one end.

What if you have no analyser? Once the static checks pass, swapping the two wires is a legitimate 20-second experiment.`,
        },
      ],
    },
    {
      title: 'Read the identity register',
      blocks: [
        `An ACK proves that *something* is at 0x76. It doesn't say what. The identity register does: it's a register that holds a fixed value identifying the chip.

Open the datasheet's memory map and find the register named \`id\`. Confirm its address and the value it should contain.`,
        {
          t: 'predict',
          q: 'To read register 0xD0 the controller must first tell the sensor which register it wants. How many bytes does the ESP32 put on the bus before the sensor sends the ID byte back, counting address bytes?',
          choices: [
            {
              t: 'Three: address+write, register number 0xD0, then address+read',
              ok: true,
              why: 'The register pointer can only be set by a write. So the read is two phases joined by a repeated start: [0xEC] [0xD0], then [0xED], and after that the sensor sends the data byte. 0xEC and 0xED are the 7-bit address 0x76 shifted left with the R/W bit appended.',
            },
            {
              t: 'One: address+read, after which the sensor sends its ID register',
              why: "A bare read returns whatever the sensor's register pointer currently selects. Nothing has told it to point at 0xD0.",
            },
            {
              t: 'Two: address+read, followed by the register number 0xD0',
              why: "After address+read, the controller is the receiver. It can't send the register number in that direction.",
            },
          ],
          reveal:
            '`i2c_master_transmit_receive` performs exactly this sequence for you. The controller ends the read by sending a NACK after the last byte it wants, and then a STOP.',
        },
        {
          t: 'code',
          lang: 'c',
          status: 'idf-checked',
          code: P5_ID,
          caption: 'Version 2 (a fragment): add a device handle and read one register',
        },
        `**You should see** \`chip id 0x60\`.

If you see \`0x58\`, your board carries a BMP280. Temperature and pressure work with the same registers, but there's no humidity. Any other value means you're talking to a different device, or the read is malformed.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise B.** A colleague copies the address from a different vendor's library and gets a NACK on every transaction, though the scan found the device. Their configuration is below. What is the mistake?`,
          code: String.raw`const i2c_device_config_t dev_cfg = {
    .dev_addr_length = I2C_ADDR_BIT_LEN_7,
    .device_address  = 0xEC,
    .scl_speed_hz    = 100000,
};`,
          hints: [
            "A 7-bit address can't be larger than 0x7F. Is this one?",
            'Write 0xEC in binary and drop the last bit. What number is left?',
          ],
          answer: { type: 'text', accept: ['8.?bit', 'shift', '0x76', 'r/?w'], nudge: 'Relate 0xEC to 0x76.' },
          solution: `\`0xEC\` is the **8-bit form** of the address. It's 0x76 shifted left one place, with the R/W bit (0 = write) in bit 0. You saw exactly this byte on the bus in the prediction above.

Some datasheets and libraries quote addresses that way ("write address 0xEC, read address 0xED"). ESP-IDF, like most APIs, wants the 7-bit address 0x76 and adds the R/W bit itself. So with 0xEC the driver sends an address no device has, and gets a NACK.

A quick test you can always apply: an address above 0x7F is in 8-bit form. Shift it right by one.`,
        },
      ],
    },
    {
      title: 'Turn the register map into code',
      blocks: [
        `You've read one register. Now build the foundation the whole driver will stand on.

Work from the *Memory map* and *Register description* sections of the datasheet. Write a \`#define\` for each register you'll use and for each bit field. Then write two functions: \`reg_read(reg, buf, len)\` and \`reg_write(reg, value)\`. Try this yourself first, and only afterwards compare with the constants at the top of the complete program in step 6.

Then answer these three questions from the datasheet, in your notebook:

1. What mode is the sensor in after power-up or reset, and does it measure anything in that mode?
2. Which register holds the mode bits, and what value starts a single ("forced") measurement?
3. Why must \`ctrl_hum\` be written *before* \`ctrl_meas\`?`,
        {
          t: 'exercise',
          prompt:
            'Using the bit positions from the table in the background section, what single byte written to `ctrl_meas` selects temperature oversampling ×1 (field value 001), pressure oversampling ×1 (001) and forced mode (01)? Give it in hex.',
          hints: [
            'Place 001 in bits 7:5, 001 in bits 4:2 and 01 in bits 1:0, and write out all eight bits.',
            'The eight bits are 001 001 01. Regroup them into two groups of four to read off the hex digits.',
          ],
          answer: {
            type: 'text',
            accept: ['^\\s*(0x)?25\\s*$'],
            nudge: 'Write the eight bits out, then group them into two hex digits.',
          },
          solution: `Put the three fields side by side: \`001\` \`001\` \`01\`. Regroup those eight bits into fours and you get binary 0010 0101, which is **0x25**.

In code you'd write this as \`(1 << 5) | (1 << 2) | 1\`. That states the intent better than the bare number does.`,
        },
        {
          t: 'exercise',
          prompt: `**Debugging exercise C.** This driver reads the ID correctly, then prints exactly the same raw temperature, \`0x80000\`, every time, however the sensor is warmed. No I2C errors are reported. What did the author leave out?`,
          code: String.raw`ESP_ERROR_CHECK(reg_read(BME280_REG_ID, &id, 1));          /* 0x60: fine */
while (1) {
    uint8_t d[3];
    ESP_ERROR_CHECK(reg_read(0xFA, d, 3));                  /* temp_msb, temp_lsb, temp_xlsb */
    int32_t adc_t = ((int32_t)d[0] << 12) | ((int32_t)d[1] << 4) | (d[2] >> 4);
    ESP_LOGI(TAG, "raw T 0x%05X", (unsigned)adc_t);
    vTaskDelay(pdMS_TO_TICKS(1000));
}`,
          hints: [
            'Look up the reset value of the temperature data registers in the memory map. Does it look familiar?',
            'What mode is the sensor in after power-up, and what does it do in that mode?',
          ],
          answer: {
            type: 'text',
            accept: ['mode', 'sleep', 'ctrl_meas', 'forced', 'normal', 'start', 'trigger'],
            nudge: 'Nothing has asked the sensor to measure.',
          },
          solution: `The sensor powers up in **sleep mode**, and nobody has ever told it to measure.

\`0x80000\` is the reset value of the temperature registers (msb 0x80, the rest 0x00). The bus works and every read succeeds, so there's no error to see. You're reading valid registers that have never been updated.

The author has to write \`ctrl_meas\` with a mode other than sleep, wait for the measurement to finish, and then read.

Remember the pattern for next time: a constant value that matches a register's documented reset value is a strong sign that the device was never configured.`,
        },
      ],
    },
    {
      title: 'Prove the arithmetic on your PC first',
      blocks: [
        `The sensor returns a raw 20-bit number that means nothing by itself. To turn it into a temperature you need two more things. Each device carries its own calibration constants in its memory, called **trimming parameters**. And the datasheet gives the formula that combines them with the raw value.

That formula is full of shifts and signed arithmetic. Get one shift or one sign wrong and you get a temperature that looks plausible but is wrong. That's the worst kind of bug to find on hardware, because nothing tells you to look for it.

So test the formula where testing is easy: on your PC, with known inputs and a known answer. The function below is the 32-bit integer temperature formula from the datasheet's *Compensation formulas* section, with a test case. Compile and run it:

\`\`\`
gcc -Wall -Wextra -std=c11 bme_test.c -o bme_test && ./bme_test
\`\`\``,
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          code: P5_HOST,
          caption:
            'bme_test.c. This runs on your PC, not on the ESP32. It was compiled and run with gcc for this course, where it prints T=25.08 C and exits 0.',
        },
        `**You should see** \`adc_t=519888  T=25.08 C\`.

Where do the test numbers come from? The constants and the expected result are those of the calculation example in Bosch's **BMP280** datasheet, whose temperature formula is the same one. As far as this course could establish, the BME280 datasheet prints the formula without worked numbers.

Check both of those statements against your own copies, and compare the function line by line with the *Compensation formulas* section.`,
        {
          t: 'exercise',
          prompt: `**Debugging exercise D.** In the test program, change the struct so that \`t2\` and \`t3\` are \`uint16_t\`, as someone would if they declared all three calibration words the same way. Initialise \`t3\` with the same bit pattern (\`(uint16_t)-1000\`, which is 64536). Predict whether the result is still 25.08 °C, then run it. Why does it change?`,
          hints: [
            'What value does `(int32_t)c->t3` have when `t3` is a `uint16_t` holding 64536?',
            'Sign extension happens only when a *signed* 16-bit value is widened. What happens to an unsigned one?',
          ],
          solution: `It's no longer 25.08 °C. The program prints **29.83 °C** and exits with status 1.

Here's the mechanism. The bit pattern 0xFC18 means −1000 as a signed 16-bit value. As a \`uint16_t\`, the same bits widen to +64 536. So \`var2\` becomes +23 933 where it should be −371, and the error grows with the square of the distance from the point where \`var2\` is zero.

The trap is that this bug is invisible on any device whose parameters happen to be positive. A board like that passes every bench test, and the next board doesn't.

The datasheet's trimming table gives the type of every parameter. Copy the signedness as carefully as you copy the address. The host test catches a mistake here in seconds.`,
        },
        {
          t: 'callout',
          kind: 'why',
          md: `This is the general method for any conversion code. Separate the pure arithmetic from the hardware access, and test the arithmetic on a PC against a test vector (a known input with its known answer) from the datasheet. Then the bus code is the only thing left to debug on the board.`,
        },
      ],
    },
    {
      title: 'Assemble the driver and take real measurements',
      blocks: [
        `You now have every piece: the bus works, the device is identified, you have register access functions, and the arithmetic is proven. Put them together in this order.

At start-up: verify the ID, reset the sensor, read the temperature trimming parameters, and configure it.

Then, in a loop: trigger one forced measurement, wait until the status register says it's done, burst-read all eight data bytes, and convert.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          code: P5_FINAL,
          caption:
            'main/main.c, version 3: register-level BME280 driver (temperature compensated; pressure and humidity raw)',
        },
        `**You should see** one line with three calibration constants first. They differ from device to device, so write yours down: they're the inputs for your own host test. After that, every two seconds, you should see a line such as \`T = 23.41 C   (raw T 0x7F2A0, raw P 0x53E10, raw H 0x6B40)\`.

Check the readings three ways:
- The temperature should be within a degree or two of the sensor from project 4. Boards often read slightly high, because the breakout and the DevKit warm the sensor.
- Breathe gently on the sensor. The raw humidity value should rise within a second or two, and the temperature should rise a little.
- If raw H is always \`0x8000\`, the humidity measurement is being skipped. Either the chip is a BMP280, or \`ctrl_hum\` wasn't applied.`,
        {
          t: 'callout',
          kind: 'mistake',
          md: `**Reading the data registers one at a time.** The sensor updates its data registers when a conversion ends. Suppose you read the msb in one transaction and the lsb in another. A new result can arrive in between, and then you combine halves of two different readings.

A single burst read from 0xF7 gives you a consistent set. Look for the datasheet's section on data readout (register shadowing) and confirm what it promises.`,
        },
      ],
    },
    {
      title: 'Look at it on the wire',
      blocks: [
        `The driver works. Now look at what it puts on the bus, so that the sequences you've been reading about become something you've seen.

If you have a logic analyser, put channel 0 on SDA, channel 1 on SCL and the ground clip on GND. Sample at 2 MHz or more, add the I2C protocol decoder, and capture one measurement cycle.

**You should see** three things, decoded:
1. The trigger: \`Start, 0x76 Write, ACK, 0xF4, ACK, 0x25, ACK, Stop\`. That's the 0x25 you worked out in step 4, being written to \`ctrl_meas\`.
2. One or more status polls: \`Start, 0x76 Write, ACK, 0xF3, ACK, Repeated start, 0x76 Read, ACK, <status>, NACK, Stop\`.
3. The burst read: \`... 0xF7, ACK, Repeated start, 0x76 Read, ACK,\` and then eight data bytes. Each is followed by ACK except the last, which is followed by **NACK**, and then \`Stop\`.

Measure the SCL period with the cursors. At 100 kHz it should be 10 µs.

Then look at the shape of a rising edge, at the highest sample rate you have. It's a curve, because the pull-up is charging the bus capacitance. That curve is what limits how fast I2C can go.`,
        {
          t: 'widget',
          name: 'logic-analyzer',
          props: { capture: 'i2c-read' },
          caption: "If you don't have an analyser, practise here by decoding a simulated I2C read by hand.",
        },
        {
          t: 'widget',
          name: 'protocol-debug',
          props: { scenario: 'no-pullups' },
          caption: 'Diagnose a simulated bus that has its pull-ups missing.',
        },
      ],
    },
  ],
  walkthrough: [
    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      code: P5_FINAL,
      caption: 'Version 3 again, with a note on each part',
      explain: [
        {
          lines: at(P5_FINAL, '#define BME280_ADDR', '#define MODE_FORCED'),
          md: 'This is the register map written as constants. Every number here comes from a named table in the datasheet, and nothing in the rest of the file uses a bare register address.',
        },
        {
          lines: at(P5_FINAL, 'static esp_err_t reg_read', /^}$/),
          md: "This is one call, but it makes two phases on the wire: START, address+W, the register number, REPEATED START, address+R, then `len` bytes with an ACK after each except the last (which gets a NACK), and STOP.\n\nUnderneath, the driver loads these as commands into the I2C peripheral's command registers and its TX FIFO. The peripheral then clocks them out and raises an interrupt when it has finished.",
        },
        {
          lines: at(P5_FINAL, 'static esp_err_t reg_write', /^}$/),
          md: 'A register write is simpler. It is a single write transaction of two bytes: the register number, then the value.',
        },
        {
          lines: at(P5_FINAL, 'static esp_err_t wait_status_clear', /^}$/),
          md: "This polls a status bit, which is better than waiting a fixed time. It delays first, so that the sensor has time to set the bit after the write that triggers it. And it gives up after about 500 ms, so that a dead sensor can't hang the task.",
        },
        {
          lines: at(P5_FINAL, 'static int32_t bme280_temp_centi', /^}$/),
          md: 'This is the function you proved on the PC in step 5, unchanged. `t_fine` is also an input to the pressure and humidity formulas, which is why temperature is always converted first.',
        },
        {
          lines: at(P5_FINAL, 'uint8_t id;', 'return ESP_ERR_NOT_FOUND'),
          md: 'The driver refuses to continue if the ID is not the one it expects. That stops it from writing configuration meant for one chip into a different one.',
        },
        {
          lines: at(P5_FINAL, 'reg_write(BME280_REG_RESET', 'wait_status_clear(STATUS_IM_UPDATE)'),
          md: "A soft reset puts every register into its documented reset state, so the driver doesn't depend on what earlier firmware left behind. After the reset, the sensor copies its calibration out of non-volatile memory, and the `im_update` bit signals that this is in progress.",
        },
        {
          lines: at(P5_FINAL, 'uint8_t c[6]', 's_cal.t3 ='),
          md: 'These six bytes hold three 16-bit words, each with its least significant byte first. The casts set the signedness: `dig_T1` is unsigned, and the other two are signed. Debugging exercise D showed what happens if you get that wrong.',
        },
        {
          lines: at(P5_FINAL, 'reg_write(BME280_REG_CTRL_HUM'),
          md: 'This sets humidity oversampling to ×1. The sensor latches this register only when `ctrl_meas` is next written, and that happens in every measurement.',
        },
        {
          lines: at(P5_FINAL, 'osrs_t = x1', 'reg_write(BME280_REG_CTRL_MEAS'),
          md: "Writing mode = forced starts one conversion of temperature, pressure and humidity. When it finishes, the sensor goes back to sleep by itself. That suits a slow sampling loop, and it keeps the sensor's self-heating low.",
        },
        {
          lines: at(P5_FINAL, 'uint8_t d[8]', '*adc_h ='),
          md: 'Temperature and pressure are 20-bit values spread over three registers, with the lowest four bits in the top half of the `xlsb` register. Humidity is 16 bits.\n\nNotice the casts to `int32_t` before each shift. They stop the shift from happening in a narrower type, where the top bits would be lost.',
        },
        {
          lines: at(P5_FINAL, 'const i2c_master_bus_config_t', 'i2c_new_master_bus'),
          md: 'This creates the bus. It assigns the pins through the GPIO matrix in open-drain mode, enables the weak internal pull-ups as a fallback, and sets up the peripheral.\n\n`glitch_ignore_cnt` sets the input filter, which ignores pulses shorter than that many clock cycles.',
        },
        {
          lines: at(P5_FINAL, 'const i2c_device_config_t', 'i2c_master_bus_add_device'),
          md: "A device handle stores the address and the SCL frequency. The driver applies the frequency by programming the peripheral's SCL high and low period registers before each transaction to that device.",
        },
      ],
    },
    `**The internal pull-ups aren't enough.** They're typically 45 kΩ (ESP32 datasheet Table 5-3). With typical breadboard capacitance, that gives rise times of a microsecond or two. That's too slow for reliable 100 kHz operation and far too slow for 400 kHz. The worked example in the testing section has the numbers.

So why does the code enable them? Only so that a bus with no resistors fails less confusingly. The real pull-ups are the 4.7 kΩ resistors on the breakout or on your breadboard.`,
  ],
  testing: [
    `Work through these checks in order. Each one says how to make the observation and what you should see.

| Check | How | You should see |
|---|---|---|
| Idle levels | DC volts from SDA to GND and from SCL to GND, no traffic | both about 3.3 V |
| Pull-up value | Board unpowered: resistance SDA to VIN, SCL to VIN | a few kΩ (often 4.7 k or 10 k). Megohms means none fitted |
| Presence | Version 1 | one device, at 0x76 or 0x77 |
| Identity | Version 2 | \`chip id 0x60\` (0x58 = BMP280) |
| Arithmetic | Host test | \`T=25.08 C\`, exit status 0 |
| Live data | Version 3 | plausible room temperature, changing in the second decimal place between readings |
| Response | Warm the sensor with a fingertip | temperature rises within seconds, then recovers |
| Fault handling | Pull the SDA jumper while running | \`measurement failed: …\` warnings, no crash; readings resume when it is replaced |
| Timing | Logic analyser on SCL | 10 µs period (100 kHz) |

**Estimating the rise time without an oscilloscope.** You can get a usable estimate from two numbers. With the board unpowered, measure the pull-up resistance. Then estimate the capacitance at roughly 10 to 20 pF per device pin, plus about 1 pF per centimetre of jumper. The rise time is t_r ≈ 0.85 × R × C.

Compare the result with the maximum rise time for your bus speed in the I2C specification's timing table (UM10204, characteristics of the SDA and SCL bus lines). In the revision this course was written from, that's 1000 ns in standard mode and 300 ns in fast mode. Confirm the figures in yours.

**Worked example: the rise time with and without real pull-ups.** Take two device pins and 20 cm of jumper. The capacitance is C ≈ 2 × 15 pF + 20 pF = 50 pF.

With 4.7 kΩ pull-ups, t_r ≈ 0.85 × 4700 × 50 × 10⁻¹² ≈ 200 ns. That's inside both limits.

With only the ESP32's internal pull-up (typically 45 kΩ), t_r ≈ 0.85 × 45 000 × 50 × 10⁻¹² ≈ 1.9 µs. That fails even the standard-mode limit.`,
    {
      t: 'callout',
      kind: 'hw',
      md: `A logic analyser shows you 0s and 1s after applying its own threshold, so slow edges look clean on it. It can't show you a rise-time problem.

So if the decoder shows the right bytes but the sensor NACKs intermittently, suspect the rise time. View the lines on an oscilloscope, or lower the pull-up value or the bus speed and see whether the fault goes away.`,
    },
  ],
  troubleshooting: [
    {
      symptom: 'The scan finds nothing, and the driver logs timeouts',
      cause: 'There are no pull-ups, the sensor has no power, SDA and SCL are swapped, or there is no common ground.',
      fix: 'Measure the idle levels (both should be 3.3 V), then VIN at the header. If those are right, swap SDA and SCL.',
    },
    {
      symptom: 'The scan finds a device at every address, or every probe fails with a timeout or bus-busy error',
      cause:
        "SDA or SCL is stuck low, either shorted to ground or held by a confused device. A simple bit-banged controller reads the low line as an ACK at every address. The ESP32 peripheral notices that the line doesn't follow what it sends, and reports an error.",
      fix: 'Measure SDA and SCL while the bus is idle. Both must be near 3.3 V. Power-cycle the sensor, and check for solder bridges on the header.',
    },
    {
      symptom: 'The scan finds the device, but every register access is NACKed',
      cause:
        'The address was given in 8-bit form, or the device handle uses the other address (0x77 where it should be 0x76, or the reverse).',
      fix: 'Use the 7-bit address that the scan reported.',
    },
    {
      symptom: 'The ID reads 0x58',
      cause: 'The board carries a BMP280, not a BME280.',
      fix: "Temperature and pressure will work, and humidity won't. If you can live with that, accept 0x58 in your ID check. Otherwise return the board.",
    },
    {
      symptom: 'The raw values stay constant at 0x80000 / 0x8000',
      cause: 'The sensor is still in sleep mode, or that measurement is being skipped (its oversampling field is 0).',
      fix: 'Write `ctrl_hum`, then `ctrl_meas` with non-zero oversampling and forced or normal mode.',
    },
    {
      symptom: 'The temperature is plausible at room temperature but wrong when the sensor is heated or cooled',
      cause:
        'The signedness or byte order of the trimming parameters is wrong, or there is a shift error in the formula.',
      fix: 'Run the host test. Then compare the dig_T values your driver prints with what a known-good driver reports for the same board.',
    },
    {
      symptom: 'The temperature reads 1 to 3 °C high',
      cause: 'The board is heating itself, and heat is also arriving from the ESP32 and the regulator.',
      fix: 'Use forced mode with a slow sample rate, and move the sensor away on longer (but still short) wires.',
    },
    {
      symptom: 'It works at 100 kHz and fails intermittently at 400 kHz',
      cause: 'The rise time is too long, because the pull-ups are too weak for the bus capacitance.',
      fix: "Shorten the wires or reduce the pull-ups (but don't go below about 1 kΩ at 3.3 V).",
    },
    {
      symptom: 'The humidity setting has no effect',
      cause: "`ctrl_hum` is written after `ctrl_meas`, so it's never latched.",
      fix: 'Write `ctrl_hum` first, and then `ctrl_meas`.',
    },
  ],
  challenge: `**Finish the driver from the datasheet.** This one is yours to work out, and no solution is given.

1. Read the remaining trimming parameters. Their addresses, sizes and signedness are in the datasheet's trimming-parameter table. Watch out for the humidity parameters: they aren't laid out as plain 16-bit words, and two of them share a register. Document the layout in a comment before you write the code.
2. Implement the pressure and humidity compensation from the *Compensation formulas* section. Decide between the integer and floating-point versions, and justify your choice for this chip.
3. **Before you run it on the board**, extend the host test with at least one test vector per quantity. If the datasheet gives none for a quantity, generate vectors by running Bosch's reference driver from its public repository on your PC, and say in your notes that you did.
4. Add a sanity check that rejects readings outside the sensor's specified operating range. Also make the driver recover from a bus error by resetting and re-initialising the sensor, where at the moment it would abort.
5. In your notebook, list three things in your driver that you verified against the datasheet, and how you verified each. Then list one thing you couldn't verify without equipment you don't have.`,
  quiz: [
    {
      kind: 'concept',
      q: 'Why can several I2C devices share the SDA wire without damaging each other, even if two transmit at once?',
      choices: [
        {
          t: 'Because devices only pull the line low or release it; a resistor supplies the high level',
          ok: true,
          why: 'With open-drain outputs, the worst case is two devices both pulling low, and that is harmless. Compare a push-pull bus, which would short 3.3 V to ground whenever two devices disagreed.',
        },
        {
          t: 'Because the controller disables every other device on the bus before it transmits',
          why: 'I2C has no enable signal. Devices are selected by an address inside the data stream, and all of them stay connected to the wire the whole time.',
        },
        {
          t: 'Because each device has a series resistor that limits the current if two disagree',
          why: 'Some designs do add series resistors. But on a shared line, safety comes from how the outputs are built, and limiting a fault current is a different thing.',
        },
      ],
    },
    {
      kind: 'code',
      q: 'What does this call put on the bus?',
      code: String.raw`const uint8_t reg = 0xF7;
uint8_t d[8];
i2c_master_transmit_receive(dev, &reg, 1, d, 8, 100);`,
      choices: [
        {
          t: 'START, address+W, 0xF7, repeated START, address+R, eight bytes, STOP',
          ok: true,
          why: 'The write phase sets the register pointer. The repeated start turns the bus around without releasing it. The sensor then auto-increments through 0xF7 to 0xFE, and the controller ACKs each data byte except the last, which it NACKs.',
        },
        {
          t: 'Eight separate read transactions, one for each register',
          why: "One call is one transaction. The sensor advances its own register pointer after each byte, so the controller doesn't have to address it again.",
        },
        {
          t: 'START, address+R, 0xF7 sent by the controller, then eight bytes from the sensor, STOP',
          why: 'After address+R the controller is receiving, so it has no way to send the register number at that point.',
        },
      ],
    },
    {
      kind: 'circuit',
      q: 'A breakout already has 10 kΩ pull-ups and you add 4.7 kΩ pull-ups on the breadboard as well. What is the effective pull-up on each line?',
      choices: [
        {
          t: 'About 3.2 kΩ',
          ok: true,
          why: "The two are in parallel: (10 × 4.7) / (10 + 4.7) ≈ 3.2 kΩ. That's still acceptable at 3.3 V (about 1 mA when the line is low). But if you add several modules that each bring their own pull-ups, the total can end up too low.",
        },
        {
          t: '14.7 kΩ',
          why: 'That would be the two in series. Here both resistors connect the same line to the same rail, side by side.',
        },
        {
          t: '4.7 kΩ, because the smaller one dominates',
          why: 'The smaller one does contribute more. But current flows through both, so the combination is lower than either one alone.',
        },
      ],
    },
    {
      kind: 'concept',
      q: 'What would happen if the driver read `temp_msb`, `temp_lsb` and `temp_xlsb` in three separate transactions while the sensor runs in normal (continuous) mode?',
      choices: [
        {
          t: 'Now and then the three bytes would come from two different conversions',
          ok: true,
          why: 'If the sensor stores a new result between your reads, you combine the high byte of one value with the low bytes of the next. Near a point where the high byte changes, that error is large. A burst read avoids it.',
        },
        {
          t: 'Nothing, because the sensor freezes its data registers while they are being read',
          why: "The sensor protects a set of registers only within one burst read. Between separate transactions it's free to update them.",
        },
        {
          t: 'The sensor would NACK the second and third reads until the next conversion ends',
          why: "Each one is a valid transaction, and the sensor acknowledges it. That's what makes the problem silent.",
        },
      ],
    },
    {
      kind: 'code',
      q: 'A driver assembles a calibration word that the datasheet defines as signed, with `c[4] = 0x18` and `c[5] = 0xFC`. What value does `x` hold?',
      code: String.raw`uint16_t t3 = (uint16_t)(c[4] | (c[5] << 8));
int32_t  x  = (int32_t)t3;`,
      choices: [
        {
          t: '64536 (0x0000FC18)',
          ok: true,
          why: 'The bit pattern 0xFC18 is −1000 as a signed 16-bit value, but 64536 as an unsigned one. Widening an unsigned type fills the upper bits with zeros. If you store the value as `int16_t` first, the widening sign-extends and you get the number the datasheet means.',
        },
        {
          t: '−1000 (0xFFFFFC18)',
          why: "That's what you'd get if the 16-bit value were held in a signed type before it was widened. Check the declared type of `t3`.",
        },
        {
          t: '6396 (0x000018FC)',
          why: 'That has the byte order swapped. The code places `c[5]` in the high byte, which gives 0xFC18.',
        },
      ],
    },
    {
      kind: 'arch',
      q: 'During bring-up of an unfamiliar I2C chip, the bus scan passes but the identity register returns an unexpected value. What is the right next step?',
      choices: [
        {
          t: 'Stop and identify the device before writing any configuration to it',
          ok: true,
          why: 'An ACK only shows that something is at that address. If you write register values meant for one chip into another, you can put it into an unknown state or, for some devices, change non-volatile settings.',
        },
        {
          t: 'Carry on, because a chip that answers at the expected address must be compatible',
          why: 'Addresses are only 7 bits, and they are widely reused. Different chips share addresses, and so do different revisions of one chip.',
        },
        {
          t: 'Remove the identity check, since it is only informational',
          why: "The check is the one piece of evidence you have about what you're talking to. Removing it hides the problem and keeps the consequences.",
        },
      ],
    },
  ],
};

const LABS = [p1, p2, p3, p4, p5];

/* ---------- section-level material contributed by these projects ---------- */
const glossary: GlossaryTerm[] = [
  {
    term: 'Push-pull output',
    def: 'An output stage with two transistors, one to the supply and one to ground. Because one of them is always on, the pin is actively driven both high and low.',
  },
  {
    term: 'Strapping pin',
    def: 'A pin whose level the chip samples at reset to choose a boot option. For example, GPIO0 on the original ESP32 selects the serial bootloader. If you put a load on a pin like this, it can stop the board booting.',
  },
  {
    term: 'Contact bounce',
    def: 'The burst of make-and-break transitions that a mechanical switch produces for a short time when you press or release it. The contacts hit, rebound and hit again before they settle.',
  },
  {
    term: 'Debounce',
    def: "Deciding a switch's state only after its signal has stopped changing. You can do it in software (by sampling, or by waiting for quiet), in hardware (with an RC filter), or both.",
  },
  {
    term: 'Duty cycle',
    def: 'The fraction of each PWM period for which the output is high. It is usually given as a percentage.',
  },
  {
    term: 'LEDC',
    def: 'The ESP32 family\'s PWM peripheral (the name is short for "LED control"). Its timers set the frequency and resolution, and its channels set the duty and drive the pins.',
  },
  {
    term: 'Low-side switch',
    def: 'A transistor placed between the load and ground. With an N-channel MOSFET, this keeps the source at ground, so a logic-level signal can drive the gate.',
  },
  {
    term: 'Flyback diode',
    def: 'A diode across an inductive load (a motor, relay or solenoid). When the switch opens, the load current carries on through the diode, which prevents a destructive voltage spike.',
  },
  {
    term: 'Logic-level MOSFET',
    def: "A MOSFET that is fully on at a logic voltage. To check, make sure its datasheet specifies R_DS(on) at a gate voltage at or below the one you'll apply. The threshold voltage alone doesn't tell you.",
  },
  {
    term: 'ADC attenuation',
    def: 'An input attenuator in the ESP32 ADC that extends the voltage range you can measure. Higher attenuation gives you a wider range and coarser steps.',
  },
  {
    term: 'Oversampling',
    def: 'Taking several ADC samples and averaging them to reduce random noise. The price is time, since every extra sample takes a conversion.',
  },
  {
    term: 'Register map',
    def: "The table in a device's datasheet that lists each register address with its bit fields, reset value and access type. It is the specification you write a driver from.",
  },
  {
    term: 'Compensation',
    def: "Converting a sensor's raw reading into a physical unit, using calibration constants that are specific to each device and stored in the sensor.",
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: "The board won't flash or boot once a circuit is attached",
    area: 'GPIO',
    causes:
      "The circuit is loading a strapping pin (GPIO0, 2, 5, 12 or 15 on the original ESP32) or a pin that is wired to the module's flash (GPIO6 to 11).",
    fix: 'Move the circuit to a free pin that is not a strapping pin. The pin table for your chip tells you which those are.',
  },
  {
    symptom: '`task_wdt: Task watchdog got triggered` naming an idle task',
    area: 'FreeRTOS',
    causes:
      'A task is looping without ever blocking, so the idle task never runs. Often the cause is a delay shorter than one tick, which `pdMS_TO_TICKS` rounds to 0.',
    fix: 'Block in every loop, with a `vTaskDelay` of at least one tick or a queue receive.',
  },
  {
    symptom: 'A pin you configured does nothing, while two unrelated pins misbehave',
    area: 'GPIO',
    causes: '`pin_bit_mask` was given a pin number where it needs a bit mask.',
    fix: 'Write `1ULL << pin`.',
  },
  {
    symptom: 'A brownout reset when a motor, relay or radio switches on',
    area: 'Power',
    causes:
      'The load current is being drawn from the DevKit regulator, or it flows through a thin ground wire shared with the logic.',
    fix: 'Give the load a separate supply, put a bulk capacitor at the load, and join the grounds at one point.',
  },
  {
    symptom: 'The ADC reading saturates below the real input voltage, or is non-linear near the ends',
    area: 'ADC',
    causes:
      "The input is outside the range of the attenuation you chose. The ESP32 ADC isn't accurate close to 0 V or close to the top of its range.",
    fix: 'Keep the signal within the range that the ESP-IDF ADC documentation gives for that attenuation, and use calibration. If the signal is too large, scale it down with a divider.',
  },
  {
    symptom: 'An I2C scan finds no device',
    area: 'I2C',
    causes: 'SDA and SCL are swapped, there are no pull-ups, the sensor has no power, or there is no common ground.',
    fix: 'Check that both lines idle at 3.3 V, and check the power at the sensor pins. Then try swapping SDA and SCL, and add 4.7 kΩ pull-ups if there are none.',
  },
];

const refs: Reference[] = [
  idfRef(
    'docs/en/api-reference/peripherals/gpio/esp32.inc',
    'ESP-IDF: GPIO summary for the original ESP32',
    'Read this for which pins are strapping pins, input-only pins or flash pins, and for how ADC2 and Wi-Fi interact.',
  ),
  idfRef('docs/en/api-reference/peripherals/gpio.rst', 'ESP-IDF: GPIO driver reference'),
  idfRef(
    'docs/en/api-reference/peripherals/ledc.rst',
    'ESP-IDF: LED control (LEDC) reference',
    'Gives the frequency and resolution ranges for each chip, and describes the fade functions.',
  ),
  idfRef('docs/en/api-reference/peripherals/adc/adc_oneshot.rst', 'ESP-IDF: ADC oneshot mode driver'),
  idfRef(
    'docs/en/api-reference/peripherals/adc/adc_calibration.rst',
    'ESP-IDF: ADC calibration driver',
    'Lists the calibration schemes for each chip, and gives the design reference voltage of 1100 mV on the ESP32.',
  ),
  {
    title: 'ESP32 Series Datasheet (v5.3)',
    url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf',
    note: 'The two tables these projects quote are Table 5-3, DC characteristics (input thresholds, typical drive capability, 45 kΩ pull resistors), and Table 4-4, ADC effective measurement ranges.',
  },
  idfRef('docs/en/api-reference/peripherals/i2c.rst', 'ESP-IDF: I2C driver (i2c_master.h)'),
  {
    org: 'Espressif',
    title: 'ESP-IDF peripheral examples (v6.1)',
    url: 'https://github.com/espressif/esp-idf/tree/v6.1/examples/peripherals',
    note: 'Reference programs for gpio, ledc, adc and i2c that you can compare your own code against.',
  },
  {
    org: 'Bosch Sensortec',
    title: 'BME280 sensor API (reference driver source)',
    url: 'https://github.com/boschsensortec/BME280_SensorAPI',
    note: "This is the manufacturer's own driver. Use it to check your register addresses and your compensation code. Its README links to the datasheet.",
  },
  {
    org: 'NXP',
    title: 'UM10204: I2C-bus specification and user manual',
    url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
    note: 'URL not load-tested from this environment.',
  },
  {
    org: 'Analog Devices',
    title: 'TMP35/TMP36/TMP37 datasheet (product page)',
    url: 'https://www.analog.com/en/products/tmp36.html',
    note: 'URL not load-tested from this environment. Look here for the pinout, output scale, supply range and load limits.',
  },
].map((r) => ({ org: 'Espressif', ...r }));

export default { skills, lessons: [], labs: LABS, glossary, troubleshooting, refs } satisfies SectionPart;
