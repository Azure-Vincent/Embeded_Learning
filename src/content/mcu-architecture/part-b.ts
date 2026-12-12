// Microcontroller architecture, part B: GPIO, clocks, interrupts, timers and watchdogs.
import type { Lesson } from '../../core/types.ts';

const R = String.raw;

export default [
  // ───────────────────────────────────────────────────────────────── 5
  {
    id: 'mcu-gpio-arch',
    title: 'GPIO architecture',
    minutes: 40,
    summary:
      'We look at what sits between a register bit and a package pin: direction, output latch, input synchroniser, the pin multiplexer, pulls and drive strength.',
    skills: ['mcu-sk-gpio', 'mcu-sk-bitops'],
    blocks: [
      `## What the GPIO block does

Here's a bug to keep in mind through this lesson. Main code toggles a status LED on pin 3 with
\`GPIO_OUT ^= (1u << 3);\`. A timer interrupt drives a stepper-motor step pulse on pin 7 of the same port with
\`GPIO_OUT |= (1u << 7);\`. Both statements are correct C, and each works alone. But once every few hours the motor
misses a step.

To see why, you need to know what's behind the pins. A **general-purpose I/O (GPIO)** block is the logic between
register bits and package pins: direction control, an output latch, an input synchroniser, the pin multiplexer,
pulls and drive strength. We'll take those one at a time.

The detail that causes the bug is that the block's registers are shared by every pin of a port. So code that
changes one pin can disturb another. The full explanation is under "Why set and clear registers exist" below.`,

      `## The pin's signal chain

The electronics section covered the pin's output transistors and input thresholds. This figure shows the digital
logic that sits behind them. Follow the output path along the top, from the latch through the multiplexer and driver
to the pin, and the input path along the bottom, from the pin back to the IN register.`,

      {
        t: 'figure',
        caption:
          'One GPIO pin, simplified. Real chips add more: analogue switches, wake-up logic and interrupt edge detectors.',
        svg: `<svg viewBox="0 0 660 300" xmlns="http://www.w3.org/2000/svg" font-family="monospace" font-size="12" fill="currentColor" stroke="currentColor">
  <g fill="none" stroke-width="1.5">
    <rect x="10" y="30" width="130" height="34" rx="4"/><rect x="10" y="84" width="130" height="34" rx="4"/>
    <rect x="10" y="138" width="130" height="34" rx="4"/><rect x="10" y="230" width="130" height="34" rx="4"/>
    <path d="M230 40 L290 60 L290 110 L230 130 Z"/>
    <path d="M360 62 L420 85 L360 108 Z" stroke="var(--sig1)"/>
    <rect x="560" y="68" width="44" height="34" rx="3"/>
    <path d="M430 220 L370 247 L430 274 Z" stroke="var(--sig2)"/>
    <rect x="250" y="230" width="84" height="34" rx="4"/>
    <path d="M140 47 H230 M140 101 H185 V70 H230 M290 85 H360 M420 85 H560"/>
    <path d="M140 155 H390 V97" stroke-dasharray="4 3"/>
    <path d="M480 85 V247 H430 M370 247 H334 M250 247 H140"/>
    <path d="M480 85 V62 M480 34 V20 M468 20 H492" stroke="var(--sig3)"/>
    <rect x="473" y="34" width="14" height="28" stroke="var(--sig3)"/>
  </g>
  <g stroke="none">
    <text x="20" y="52">peripheral out</text><text x="20" y="106">OUT latch bit</text>
    <text x="20" y="160">DIR / OE bit</text><text x="20" y="252">IN register bit</text>
    <text x="246" y="90">MUX</text><text x="200" y="150">(function select)</text>
    <text x="345" y="52" fill="var(--sig1)">output driver</text>
    <text x="571" y="90">pin</text><text x="500" y="44" fill="var(--sig3)">pull-up resistor</text><text x="500" y="58" fill="var(--sig3)">(switchable)</text>
    <text x="352" y="210" fill="var(--sig2)">Schmitt input</text><text x="258" y="252">2-FF sync</text>
    <text x="150" y="290">input path also feeds peripherals and the interrupt edge detector</text>
  </g>
</svg>`,
      },

      `You'll find the same registers on every MCU, under different names. The names change from vendor to vendor
but the roles don't, so learn the roles:

| Role | Bench-MCU | ESP32 | MSPM0 | MAX78000 (MSDK) |
|---|---|---|---|---|
| Direction / output enable | \`GPIO_DIR\` | \`GPIO_ENABLE_REG\` | \`DOE31_0\` | \`outen\` |
| Output latch | \`GPIO_OUT\` | \`GPIO_OUT_REG\` | \`DOUT31_0\` | \`out\` |
| Pin level | \`GPIO_IN\` | \`GPIO_IN_REG\` | \`DIN31_0\` | \`in\` |
| Atomic set / clear / toggle | \`GPIO_SET/CLR/TOGGLE\` | \`…_W1TS\` / \`…_W1TC\` | \`DOUTSET/CLR/TGL31_0\` | \`out_set\` / \`out_clr\` |
| Function select | none | IO MUX and GPIO matrix | \`IOMUX PINCM\` registers | \`en0/en1/en2\` alternate-function bits |

The register names for the real chips are written as they appear in the vendor headers. For offsets and bit
positions, open the header or the reference manual.

### The output latch and the input register are different things

It's natural to think of "the pin's value" as one thing. The hardware keeps two.

Writing the **output** register sets a flip-flop. Reading the **input** register samples the actual voltage on the
pin, through a Schmitt-trigger buffer and a two-flip-flop synchroniser.

The two can disagree. The pin may be configured as an input, overloaded, shorted, or not yet settled (a few
nanoseconds). So choose the register by the question you're asking. To know what you *commanded*, read the output
latch. To know what the *world* is doing, read the input register.

Two parts of that input path deserve a sentence each. The **Schmitt trigger** has **hysteresis**: its rising
threshold is higher than its falling one, so a slow or noisy edge produces one clean transition instead of a burst.
The **synchroniser** lines up an asynchronous external edge with the system clock, at the cost of two or so clock
cycles of delay.

### Why set and clear registers exist

Now back to the motor that misses a step. You saw in the CPU lesson that \`GPIO_OUT |= mask\` is a load, an OR and a
store. Suppose an interrupt changes another bit of the same register between the load and the store. The store then
writes back a stale copy, and the interrupt's change is erased.

That's the missed step pulse from the start of this lesson. The main loop loaded \`GPIO_OUT\`, the timer interrupt
set pin 7, and the main loop stored its old copy with pin 7 low.

Let's go through it one instruction at a time on Bench-MCU, where \`GPIO_OUT\` is at \`0x4000_0004\`. Pins 3 and 7
both start low, so the latch holds \`0x0000_0000\`:

\`\`\`
     who    instruction                      r0 (main)    r1 (ISR)     GPIO_OUT latch
 1   main   load  r0 <- [0x40000004]         0x00000000                0x00000000
 2   main   r0 = r0 ^ 0x08                   0x00000008                0x00000000
            -- timer interrupt taken here: r0 is saved and will be restored untouched --
 3   ISR    load  r1 <- [0x40000004]                      0x00000000   0x00000000
 4   ISR    r1 = r1 | 0x80                                0x00000080   0x00000000
 5   ISR    store [0x40000004] <- r1                      0x00000080   0x00000080   pin 7 high
            -- return from interrupt --
 6   main   store [0x40000004] <- r0         0x00000008                0x00000008   pin 7 low again
\`\`\`

Step 6 is correct from main's point of view: it writes the value it computed. But it computed that value from a copy
taken at step 1, before pin 7 changed.

Nothing faulted, and both pieces of code are correct by themselves. The bug exists only in the interleaving. That's
why it shows once every few hours and never when you single-step.

So how do you fix it? The trouble comes from the read, so remove the read. A **set register** does that. With
\`GPIO_SET\` at \`0x4000_000C\` and \`GPIO_TOGGLE\` at \`0x4000_0014\`, the same two jobs are
\`store [0x40000014] <- 0x08\` in main and \`store [0x4000000C] <- 0x80\` in the handler. Each is one bus write, and
the peripheral applies it to the latch itself. Whichever order they land in, the result is \`0x0000_0088\`.

Look at what the hardware is doing for you there. Writing \`1u << 7\` to \`GPIO_SET\` is a single store, and the
hardware ORs it into the latch. Bits written as 0 are untouched. There's no window between a load and a store, so no
lock is needed.

Use the set/clear/toggle registers for every output change in code that shares a port with an interrupt or another
task.

### Pin multiplexing

A package has fewer pins than the chip has signals, so pins have to be shared. Each pin has a **multiplexer** that
chooses which internal signal drives it and which peripherals listen to it: plain GPIO, UART TX, a timer output, an
analogue input. Until you select the function, the peripheral is running but connected to nothing.

Chips do the selecting in one of two ways:

- **Fixed alternate functions** (MAX78000, MSPM0, most Cortex-M parts): each pin offers a short list, such as
  "GPIO, UART0 TX, timer capture". You'll find the table in the datasheet's pin description.
- **Routing matrix** (ESP32): most digital peripheral signals can be routed to almost any pin through the GPIO
  matrix, at the cost of extra delay. A few high-speed functions use fixed IO MUX pins. Some pins have restrictions
  that no routing can fix: on the original ESP32, GPIO34 to 39 are input-only with no pulls, and GPIO6 to 11 are
  normally taken by the module flash.

### Pulls and drive strength

Three more settings shape how the pin behaves electrically:

- **Internal pull-up / pull-down**: a weak resistor, typically tens of kilohms, that you can switch on per pin. It's
  enough to define the level of an unconnected input or a push-button, and too weak for I2C at speed. The exact
  value is given as a wide range in the datasheet's electrical table.
- **Drive strength**: many chips let you choose how hard the output transistors drive (in mA). Higher strength gives
  faster edges and more current, but also more ringing, EMI and supply noise. Use the lowest setting that meets your
  timing.
- **Open-drain mode**: only the low-side transistor is used. This is required for shared lines such as I2C.`,

      {
        t: 'predict',
        q: 'Pin 4 is configured as an output and firmware writes 1 to its output latch. The pin is accidentally shorted to ground on the PCB. What do the output register and the input register read?',
        choices: [
          {
            t: 'Both read 1',
            why: 'One of these registers is a flip-flop that your code wrote. The other reports a voltage. Which voltage is on the pin?',
          },
          {
            t: 'Output register 1, input register 0',
            ok: true,
            why: 'The latch still holds what you wrote. The input path samples the real pin, and the short is holding that low.',
          },
          {
            t: 'Both read 0, because the short forces the latch low',
            why: "A pin can't write back into the output flip-flop. Look at the figure: there is no path from the pad to the latch.",
          },
        ],
        reveal:
          "This difference gives you a free diagnostic. After you drive a pin, read it back through the input register. A mismatch means a short, contention with another driver, or a pin that isn't muxed to GPIO at all. Note one more thing about this case: the output transistor is now sourcing its short-circuit current, and that is how pins get damaged.",
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Configuring the peripheral but not the pin',
        md: 'The UART is enabled, the baud rate is right, the transmit register accepts bytes, and the scope shows a flat line. What happened? The peripheral is working, but its TX signal was never routed to the pin. On every chip, "bring up a peripheral" has three separate steps: enable its clock (and power, on MSPM0), select the pin function, then configure the peripheral.',
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Internal pull-up or external resistor?',
        md: 'Use the internal pull for buttons and for defining unused inputs, because it costs nothing. Use an external resistor when the value matters: for I2C rise time, or for a defined level *before* firmware runs, for example on a MOSFET gate or a strapping pin. The reason is that internal pulls are off at reset on most chips, and their value is loosely specified.',
      },

      {
        t: 'widget',
        name: 'c-lab',
        title: 'C lab: change outputs with no read-modify-write',
        props: {
          title: 'Atomic set, clear and toggle',
          prompt: `Bench-MCU has write-only \`GPIO_SET\` (offset \`0x0C\`), \`GPIO_CLR\` (\`0x10\`) and \`GPIO_TOGGLE\` (\`0x14\`) registers. The predefined header already declares them.

\`board_init()\` sets up six outputs with a starting pattern. Complete \`update_outputs()\` so that pin 5 is set, then pin 0 is cleared, then pin 9 is toggled, **without ever reading \`GPIO_OUT\`** and with exactly three stores, in that order. Other pins must not change.

The test watches every change of the output latch, so it sees the three separate steps. What it cannot see is whether a store was preceded by a read: Bench-MCU would accept \`GPIO_OUT |= …\` here. The next lab shows why real hardware does not forgive it.`,
          starter: R`#include <stdint.h>
#include <stdio.h>

static void board_init(void)
{
    GPIO_DIR = 0x0333u;    /* pins 0,1,4,5,8,9 are outputs */
    GPIO_OUT = 0x0113u;    /* pins 0,1,4,8 start high      */
}

static void update_outputs(void)
{
    /* TODO: set pin 5, clear pin 0, toggle pin 9.
       Use GPIO_SET, GPIO_CLR and GPIO_TOGGLE only. */
}

int main(void)
{
    board_init();
    update_outputs();
    printf("OUT=%x\n", GPIO_OUT);
    return 0;
}
`,
          solution: R`#include <stdint.h>
#include <stdio.h>

static void board_init(void)
{
    GPIO_DIR = 0x0333u;
    GPIO_OUT = 0x0113u;
}

static void update_outputs(void)
{
    GPIO_SET = (1u << 5);
    GPIO_CLR = (1u << 0);
    GPIO_TOGGLE = (1u << 9);
}

int main(void)
{
    board_init();
    update_outputs();
    printf("OUT=%x\n", GPIO_OUT);
    return 0;
}
`,
          tests: [
            {
              name: 'pin 5 set, pin 0 cleared, pin 9 toggled, others unchanged',
              regs: { GPIO_OUT: 0x0332, GPIO_DIR: 0x0333 },
              stdoutIncludes: 'OUT=332',
              noWarning: 'write-only',
            },
            {
              name: 'the latch changes in three single-pin steps: set 5, clear 0, toggle 9',
              gpioTrace: [0x0113, 0x0133, 0x0132, 0x0332],
            },
          ],
          hints: [
            'Work out the expected result by hand first: start `0x0113`, set bit 5, clear bit 0, toggle bit 9. Which register does each of those three jobs?',
            'Each of the three registers takes a mask: a 1 means "act on this pin", a 0 means "leave it". So each statement names exactly one pin.',
            'These registers are write-only. Use `=`, never `|=`: an OR would first read a register that has no meaningful read value. The first statement is `GPIO_SET = (1u << 5);`.',
          ],
          explain:
            'Each statement compiles to a single store. An interrupt can arrive between any two of them, change other pins of the port, and nothing is lost, because no statement carries a stale copy of the latch.',
        },
      },

      {
        t: 'exercise',
        prompt: `Main code runs \`GPIO_OUT ^= 0x08;\` (toggle pin 3). \`GPIO_OUT\` is \`0x00\` beforehand. An interrupt handler that executes \`GPIO_OUT |= 0x80;\` (set pin 7) runs after main's load and before main's store. What is \`GPIO_OUT\` after both have finished? Answer in hex.`,
        hints: [
          'Each of the two statements is three steps: load, modify, store. Write out all six steps in the order they really execute.',
          "Main's load happened before the interrupt. After the handler has run, does anything refresh main's copy?",
          'The handler makes the latch 0x80. Main then works out its new value from the copy it loaded earlier (0x00), not from 0x80, and stores that.',
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(0x)?0?8h?\\s*$'],
          nudge: 'Which copy of the register does main store back?',
        },
        solution: `Take the steps in the order they run. Main loads \`0x00\`. The handler then sets the latch to \`0x80\`. Main still holds its old copy, so it stores \`0x00 ^ 0x08 = 0x08\`. The final value is **0x08**.

Pin 7 is low again. The step pulse lasted only as long as the gap between the handler's exit and main's store, perhaps a hundred nanoseconds. With \`GPIO_TOGGLE = 0x08\` and \`GPIO_SET = 0x80\` the result would be \`0x88\`.`,
      },

      {
        t: 'widget',
        name: 'c-lab',
        title: 'C lab: catch the lost update, then remove it',
        props: {
          title: 'A read-modify-write that loses step edges',
          prompt: `Now make the bug from the opening problem happen. A timer interrupt produces one edge on the stepper STEP pin (pin 7) per period and checks, each time it runs, that the pin is still in the state it left it in. Main code blinks the status LED on pin 3 two hundred times.

\`led_toggle()\` is written as the three steps the compiler really emits: load, modify, store. Writing them out makes the gap visible; the interrupt can land in it, as it can on real hardware between any two instructions.

1. Run the starter and read the \`lost=\` figure.
2. Change \`led_toggle()\` so that no step edge can be lost. Do not change the handler, and do not disable interrupts.

A one-line \`GPIO_OUT ^= (1u << 3);\` is the same three instructions and is not a fix: Bench-MCU, like a real CPU, can take the interrupt between its load and its store, and the test still reports lost edges. \`GPIO_TOGGLE\` is write-only, so \`GPIO_TOGGLE |= ...\` (which reads it first) is rejected too.`,
          starter: R`#include <stdint.h>
#include <stdio.h>

#define TIM_ENABLE       (1u << 0)
#define TIM_AUTO_RELOAD  (1u << 1)
#define TIM_IRQ_EN       (1u << 2)
#define TIM_EXPIRED      (1u << 0)

static volatile uint32_t steps;   /* edges the handler has produced on pin 7 */
static volatile uint32_t lost;    /* times it found pin 7 changed behind its back */

/* Timer handler: one edge on STEP (pin 7) per period. Do not change. */
void __attribute__((interrupt(IRQ_TIMER))) step_isr(void)
{
    TIM_STATUS = TIM_EXPIRED;                          /* acknowledge (W1C) */
    if (((GPIO_OUT >> 7) & 1u) != (steps & 1u)) {      /* not as we left it? */
        lost++;
        GPIO_TOGGLE = (1u << 7);                       /* put it back */
    }
    GPIO_TOGGLE = (1u << 7);                           /* the step edge */
    steps++;
}

/* Main-loop job: blink the status LED on pin 3. */
static void led_toggle(void)
{
    uint32_t copy = GPIO_OUT;     /* LOAD   */
    copy ^= (1u << 3);            /* MODIFY */
    GPIO_OUT = copy;              /* STORE  */
}

int main(void)
{
    uint32_t i;
    uint32_t led_bad = 0u;

    GPIO_DIR = (1u << 3) | (1u << 7);
    GPIO_OUT = 0u;
    TIM_LOAD = 9u;
    TIM_CTRL = TIM_ENABLE | TIM_AUTO_RELOAD | TIM_IRQ_EN;

    for (i = 0u; i < 200u; i++) {
        led_toggle();
        if (((GPIO_OUT >> 3) & 1u) != ((i + 1u) & 1u)) {
            led_bad++;                                 /* LED did not toggle */
        }
    }
    TIM_CTRL = 0u;

    printf("led_ok=%d stepping=%d lost=%d\n",
           led_bad == 0u ? 1 : 0, steps > 20u ? 1 : 0, (int)lost);
    return 0;
}
`,
          solution: R`#include <stdint.h>
#include <stdio.h>

#define TIM_ENABLE       (1u << 0)
#define TIM_AUTO_RELOAD  (1u << 1)
#define TIM_IRQ_EN       (1u << 2)
#define TIM_EXPIRED      (1u << 0)

static volatile uint32_t steps;
static volatile uint32_t lost;

void __attribute__((interrupt(IRQ_TIMER))) step_isr(void)
{
    TIM_STATUS = TIM_EXPIRED;
    if (((GPIO_OUT >> 7) & 1u) != (steps & 1u)) {
        lost++;
        GPIO_TOGGLE = (1u << 7);
    }
    GPIO_TOGGLE = (1u << 7);
    steps++;
}

static void led_toggle(void)
{
    GPIO_TOGGLE = (1u << 3);      /* one store, no copy to go stale */
}

int main(void)
{
    uint32_t i;
    uint32_t led_bad = 0u;

    GPIO_DIR = (1u << 3) | (1u << 7);
    GPIO_OUT = 0u;
    TIM_LOAD = 9u;
    TIM_CTRL = TIM_ENABLE | TIM_AUTO_RELOAD | TIM_IRQ_EN;

    for (i = 0u; i < 200u; i++) {
        led_toggle();
        if (((GPIO_OUT >> 3) & 1u) != ((i + 1u) & 1u)) {
            led_bad++;
        }
    }
    TIM_CTRL = 0u;

    printf("led_ok=%d stepping=%d lost=%d\n",
           led_bad == 0u ? 1 : 0, steps > 20u ? 1 : 0, (int)lost);
    return 0;
}
`,
          tests: [
            {
              name: 'the LED still toggles 200 times, the stepper keeps stepping, and no edge is lost',
              stdoutIncludes: 'led_ok=1 stepping=1 lost=0',
              noWarning: 'write-only',
            },
          ],
          hints: [
            'Run the starter first. `lost` is not zero. Between which two of the three statements in `led_toggle()` must the handler run for an edge to be undone?',
            'The damage is done by the STORE: it writes back a copy of the whole port taken before the handler changed pin 7. Which Bench-MCU register changes pin 3 without needing a copy of the port at all?',
            'Replace the three statements with one write of the pin-3 mask to `GPIO_TOGGLE`.',
          ],
          explain:
            'With `GPIO_TOGGLE = (1u << 3);` main never holds a copy of the port, so there is nothing stale to write back; the handler can run before or after that single store and both changes survive. Disabling interrupts around the three statements would also work, at the cost of interrupt latency. In the starter the handler lands in the gap dozens of times in 200 passes only because the simulated timer is absurdly fast compared with the loop; on a real board the same bug might show once an hour, which makes it far harder to find.',
        },
      },

      `## Going further: a pin with two jobs

A board uses an ESP32 pin as a **strapping pin**, meaning the chip samples it at reset to choose the boot mode.
After boot, the same pin is a chip-select output for an SPI device whose select line has an external pull-up.

List what the pin's state is at each of these moments, and whether anything conflicts: (a) during reset, (b) in the
ROM before your code runs, (c) after your GPIO setup. Then check your reasoning against the strapping-pin table in
the ESP32 datasheet.

The general lesson is that a pin has a life before \`main()\`, and external parts see all of it.`,
    ],
    quiz: [
      {
        q: 'Why does writing a mask to a "set" register avoid the race that `OUT |= mask` has?',
        kind: 'arch',
        choices: [
          {
            t: 'It is one store with no preceding load, so no stale copy exists',
            ok: true,
            why: 'The OR still happens, but the hardware does it inside the peripheral, in the same clock cycle as the write. Software never holds a copy.',
          },
          {
            t: 'The set register disables interrupts while it is written',
            why: 'No interrupt masking takes place. Look at how many bus accesses the write needs compared with `|=`.',
          },
          {
            t: 'The compiler emits an atomic instruction for that register',
            why: 'The compiler emits an ordinary store, the same as for any other register. The atomicity comes from how the register is implemented in hardware.',
          },
        ],
      },
      {
        q: 'A pin is an input with no pull and nothing connected. Reading it returns:',
        kind: 'circuit',
        choices: [
          {
            t: 'An unpredictable level that can change with nearby signals',
            ok: true,
            why: 'A floating CMOS input has no defined voltage. It follows leakage and whatever noise couples onto it.',
          },
          {
            t: '0, because with nothing driving the pin there is no voltage on it',
            why: '"Not driven" isn\'t the same as "driven low". With no current path to anything, nothing defines the voltage.',
          },
          {
            t: '1, because CMOS inputs default high when left open',
            why: 'A default high level needs a pull-up to provide it, and no pull is enabled here.',
          },
        ],
      },
      {
        q: 'A UART transmits correctly according to its status flags, but the TX pin never moves. What is the first thing to check?',
        kind: 'arch',
        choices: [
          {
            t: "Whether the pin's function select routes UART TX to it",
            ok: true,
            why: 'Without the mux setting, the pin stays a GPIO or high-impedance, whatever the UART does behind it.',
          },
          {
            t: 'Whether the baud rate divisor is correct, since a wrong one stops the output',
            why: 'A wrong divisor still produces edges on the pin. They come at the wrong rate, but the pin moves.',
          },
          {
            t: 'Whether the receive FIFO is full, which pauses the transmitter',
            why: "The state of the receive side doesn't gate the transmitter's pin.",
          },
        ],
      },
      {
        q: 'What does the Schmitt trigger on a digital input provide?',
        kind: 'circuit',
        choices: [
          {
            t: 'Separate rising and falling thresholds, so a slow edge gives one transition',
            ok: true,
            why: 'This is hysteresis. It stops the input from chattering while the voltage passes slowly through the threshold region.',
          },
          {
            t: 'Protection of the pin against voltages above the supply rail',
            why: "Over-voltage is handled (to a limited extent) by clamp structures. The input buffer's thresholds play no part in it.",
          },
          {
            t: 'Removal of mechanical switch bounce, so buttons need no debouncing',
            why: "Bounce is a real series of full-swing edges that lasts milliseconds. Hysteresis of a few hundred millivolts doesn't hide edges that large.",
          },
        ],
      },
      {
        q: 'On the original ESP32, a design needs an output with an internal pull-up on GPIO35. What is the problem?',
        kind: 'circuit',
        choices: [
          {
            t: 'GPIO34–39 are input-only and have no internal pulls',
            ok: true,
            why: 'These pads have no output drivers and no pull resistors. The hardware is missing, so no register setting can change that.',
          },
          {
            t: 'GPIO35 is connected to the module flash',
            why: 'The pins wired to the module flash are a different group. GPIO35 is not one of them.',
          },
          {
            t: 'GPIO35 is a strapping pin, so its level is fixed by the boot mode',
            why: 'The strapping pins on this chip are a different set. Check the list in the pin documentation.',
          },
        ],
      },
      {
        q: 'Why choose a lower drive-strength setting when the timing budget allows it?',
        kind: 'circuit',
        choices: [
          {
            t: 'Slower edges reduce ringing, radiated noise and supply bounce',
            ok: true,
            why: "What sets a signal's high-frequency content is how fast its edges are, not how often it switches.",
          },
          {
            t: 'It lowers the output high voltage, which protects whatever the pin drives',
            why: "Drive strength changes the available current and the edge speed. Into a light load, it doesn't change the logic-high voltage.",
          },
          {
            t: 'It makes the pin 5 V tolerant',
            why: "Voltage tolerance is a property of the pad structure. Drive settings don't change it.",
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 6
  {
    id: 'mcu-clocks',
    title: 'Clock systems and oscillators',
    minutes: 40,
    summary:
      'Every flip-flop in the chip waits for a clock edge. We look at where those edges come from, how accurate they are, and what happens to a peripheral whose clock is off.',
    skills: ['mcu-sk-clock'],
    blocks: [
      `## What the clock system does

Every flip-flop in the chip changes state only on a clock edge. So something has to produce those edges and deliver
them, and that something is the **clock system**. It has three parts: the oscillators that produce the edges, the
PLL and dividers that derive other frequencies from them, and the gates that pass a clock to each peripheral or
block it.

You need to understand it because it causes two kinds of fault that look like wiring faults and aren't:

1. Baud rates and timing follow the accuracy of the oscillator. For example, a UART link can work at room
   temperature and print garbage when the enclosure sits in the sun.
2. A peripheral whose clock is off doesn't respond to register accesses. For example, a new driver writes a
   configuration value to a timer register, reads it back, and gets zero every time.

By the end of the lesson you'll be able to explain both.`,

      `## From oscillator to peripheral

We'll follow the clock in the direction it travels: the sources first, then the PLL that multiplies a source, then
the tree that distributes the result.

### Where clock edges come from

An MCU usually has several clock sources, because no single one is cheap, fast to start and accurate all at once.
Compare them on those terms:

| Source | Typical accuracy | Start-up | Cost | Use |
|---|---|---|---|---|
| Internal **RC oscillator** | around ±1 % after factory trim; worse over temperature and voltage (datasheet) | Microseconds | Free | Default system clock, fast wake-up |
| **Crystal** oscillator | tens of parts per million (0.001 to 0.005 %) | Milliseconds | Crystal, two capacitors, two pins | Radio, USB, CAN, accurate baud rates, timekeeping |
| Low-frequency **32.768 kHz crystal** | tens of ppm | Hundreds of ms | Small crystal | Real-time clock: 32768 = 2¹⁵ divides to exactly 1 Hz |
| Internal low-power RC (tens of kHz) | several percent | Fast | Free | Watchdog, wake-up timer in deep sleep |

### The PLL: getting a higher frequency

A crystal gives you accuracy, but what if the CPU needs to run faster than the crystal's frequency? A
**phase-locked loop (PLL)** multiplies a reference frequency.

Here's how. It contains a voltage-controlled oscillator. It divides that oscillator's output down, compares the
result with the reference, and steers the oscillator until the two match. The outcome is f_out = f_ref × N / M.

Three properties follow. A PLL inherits the accuracy of its reference, it takes time to lock, and it draws current.
It's how a crystal of typically 40 MHz becomes a 240 MHz CPU clock on an ESP32.

### The clock tree

Now the edges have to reach the CPU and each peripheral. The path they take is called the **clock tree**, and it has
three stages:

1. The sources feed a multiplexer that selects the **system clock**.
2. Dividers derive the CPU clock and one or more peripheral bus clocks from it.
3. Each peripheral then has a **clock gate**: an enable bit that passes or blocks the clock to that peripheral's
   flip-flops.`,

      {
        t: 'ascii',
        caption: 'A generic clock tree. Draw one like this for any new chip before you write a driver for it.',
        text: R`  internal RC ──┐
  crystal ──────┼─► [ MUX ] ─► SYSCLK ─► [ /div ] ─► CPU clock
  crystal ─► PLL┘                 │
                                  ├─► [ /div ] ─► peripheral bus clock ─┬─[gate]─► UART0
                                  │                                     ├─[gate]─► TIMER0
                                  │                                     └─[gate]─► ADC
  32.768 kHz crystal ─────────────┴─► RTC, low-power timers
  low-power RC ─────────────────────► watchdog, wake-up timer`,
      },

      `### A peripheral with its clock off ignores you

Remember from the MMIO lesson that registers are flip-flops, and a flip-flop only changes on a clock edge. So what
happens to a peripheral when its gate is closed? Writes to its registers are lost, reads return zero or stale
values, and on some chips the access faults.

That's the second fault in the list at the start of this lesson: the driver that kept reading back zero. The fix is
one bit in a clock-control register, and it must be set **before** any other access.

Why would a chip leave a peripheral's clock off in the first place? To save power. Dynamic power is proportional to
switched capacitance × V² × frequency, and a gated peripheral switches nothing. Chips come out of reset with most
gates closed for that reason.

### Why baud rates depend on clock accuracy

Now the first fault, the UART that fails in the sun. A UART has no clock wire. Each side counts its own clock to
decide where the bits are, so the baud rate is f_clk divided by an integer (or fractional) divisor.

The receiver resynchronises on the start bit, then samples the middle of each of the following bits. Any mismatch
between the two clocks makes each sample land a little further from the middle than the last. Over a 10-bit frame
the timing error accumulates. If it reaches about half a bit by the last sample, the stop bit is read wrongly.

Let's put a number on that. Half a bit over roughly 9.5 bit-times is about 5 % *total* mismatch between the two
ends. Then allow margin for edge distortion and sampling granularity, and the usual budget is **about ±2 % per
side**.

Two error sources spend that budget, and you have to add them:

- **Divisor rounding**: 16 MHz / 115200 = 138.89, and an integer divisor of 139 gives 115,108 baud, an error of
  −0.08 %. That's negligible. Coarser dividers are another matter. An oversampling-by-16 UART needs
  16 MHz / (16 × 115200) = 8.68, which rounds to 9, an error of −3.5 %. Rounding like that can use the whole budget
  by itself.
- **Oscillator tolerance**: an RC oscillator that is ±1 % at room temperature and drifts a further percent or two
  when hot. That is the first fault in the list at the start of this lesson.

This is why odd frequencies such as 7.3728 MHz exist: 7,372,800 / 115,200 = 64 exactly, so the divisor needs no
rounding.`,

      `## The clock systems of the three course platforms

Each of the three chips has the same parts you saw in the generic tree, arranged its own way.

**MAX78000.** The device header lists five oscillators (nominal): IPO 100 MHz and ISO 60 MHz internal oscillators,
IBRO 7.3728 MHz (the baud-rate-friendly one), ERTCO 32.768 kHz crystal for the RTC, and INRO around 30 kHz for
low-power timing. Peripheral clocks are gated through the global control block's peripheral clock-disable
registers. MSDK drivers open the gate in their \`_Init\` functions.

**MSPM0L2228.** The 2026 eCTF reference design runs the CPU at 32 MHz from the internal oscillator, which is also
the part's maximum CPU frequency (datasheet SLASF94A, Features: "frequency up to 32MHz").

MSPM0 peripherals go a step further than a clock gate. Each has its own power-enable register, and reads or writes
made before power is enabled don't take effect. TI's driver library calls this \`DL_<peripheral>_enablePower()\`,
and generated code calls it first.

**ESP32.** A crystal on the module feeds a PLL (ESP-IDF's default setting is 40 MHz, with 26 and 32 MHz as
options). The CPU clock is selectable up to 240 MHz, and most peripherals run from a bus clock (APB) that ESP-IDF's
\`soc.h\` defines as 80 MHz. The clock-tree figure in the technical reference manual shows how the two are derived.

Peripheral clocks are enabled and held in reset through system-level registers, and ESP-IDF drivers do that for
you. There is one trap to know about. When the CPU clock is switched below 80 MHz to save power, the APB clock
follows the CPU clock. Every baud rate and timer period derived from the APB clock changes with it, so the driver
must be told.`,

      {
        t: 'predict',
        q: 'A driver for TIMER0 writes its reload register, then enables the timer clock gate, then starts the timer. The reload value was 1000. What period does the timer run with?',
        choices: [
          {
            t: '1000 counts: the write was stored and took effect once the clock arrived',
            why: 'A register needs a clock edge to store a value. Was there one at the register at the time of the write?',
          },
          {
            t: "Whatever the reload register's reset value gives",
            ok: true,
            why: 'With the gate closed, the register never clocked the 1000 in. Only accesses made after the gate opens count.',
          },
          {
            t: 'The timer does not run at all, because its configuration is incomplete',
            why: 'The start command came after the gate was opened, so it does take effect. The write that vanished was the earlier one.',
          },
        ],
        reveal:
          'Order matters. Clock (and power) comes first, then reset release if the chip has one, then configuration, then enable. If a driver "sometimes works" depending on what ran before it, it usually has this ordering wrong and is being rescued by another driver that shares the same gate.',
      },

      `## Worked example: is the internal oscillator good enough?

Let's use the ±2 % budget on a real decision. The link is 115,200 baud between an MCU on its internal RC oscillator
and a PC adapter with a crystal. Add up the errors one at a time:

1. **PC side.** It has a crystal, about ±0.01 %. We can ignore it.
2. **MCU divisor error.** 32 MHz / 115200 = 277.78. With a fractional divider this can be made well under 0.1 %.
3. **MCU oscillator.** Suppose the datasheet gives ±1.2 % over the full temperature and voltage range (an assumed
   figure; use yours).
4. **Total** ≈ 1.3 %. That's under the ±2 % budget on this side, and the far side contributes nearly nothing. So
   this link is acceptable.

Now change one thing: connect two such MCUs to each other. In the worst case one is +1.3 % and the other is −1.3 %.
That's a total of 2.6 % out of a roughly 5 % ceiling, before any cable effects.

That is marginal, and it will fail first when the two boards are at different temperatures. You have three ways
out: fit a crystal, lower the baud rate tolerance requirement with a protocol that resynchronises more often, or
calibrate the RC oscillator against a known reference.`,

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Changing the system clock and forgetting everything derived from it',
        md: 'Baud divisors, timer prescalers, ADC sample times, flash wait states and the SysTick reload were all computed for the old frequency. If you switch the clock source without recomputing them, every one of them breaks at once. Keep one function that owns the clock configuration, and derive everything else from a single `system_clock_hz` value.',
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'RC or crystal?',
        md: `Choose the internal RC when cost, board area, start-up time and sleep current matter most, and the only timing-sensitive interface is a UART to a crystal-clocked partner.

Choose a crystal when the chip has a radio, USB or CAN, when two RC-clocked devices must talk at high baud rates, or when you keep wall-clock time.

Many designs use both: the RC for a fast wake, then the crystal once it has stabilised.`,
      },

      {
        t: 'callout',
        kind: 'security',
        title: 'The clock is an attack surface',
        md: "An attacker who controls an external clock input can insert one short cycle, called a **clock glitch**. The aim is to make an instruction be fetched or executed incorrectly, for instance to skip the branch after a signature check. Internal oscillators are harder to glitch than an external clock pin. The fault-injection material in the security section builds on this lesson's clock tree.",
      },

      {
        t: 'exercise',
        prompt: `A UART divides its clock by an integer divisor: baud = f_clk / divisor. With f_clk = 8,000,000 Hz and a target of 115,200 baud, choose the nearest integer divisor and give the resulting baud-rate error in percent (sign not required, one decimal place).`,
        hints: [
          "What divisor would give exactly 115,200 baud? It won't be a whole number, and the register only holds whole numbers.",
          'The ideal divisor is 8,000,000 / 115,200 = 69.44. Round it, then work out what baud rate the rounded divisor really produces.',
          'Actual baud = 8,000,000 / 69. Then error = (actual − target) / target, as a percentage.',
        ],
        answer: { type: 'number', value: 0.6, tol: 0.1, unit: '%' },
        solution: `The ideal divisor is 69.44, so the nearest integer is 69. That divisor gives 8,000,000 / 69 = 115,942 baud. The error is (115,942 − 115,200) / 115,200 = **+0.64 %**. That leaves about 1.3 % of the ±2 % budget for the oscillator itself.`,
      },

      `## Going further: clock drift over a day

A sensor node sleeps with only a 32.768 kHz crystal running and wakes once an hour to transmit. Its crystal is
specified at ±20 ppm. A receiver opens a listening window around the expected time. After 24 hours without
resynchronising, how wide must the window be to guarantee it catches the transmission, if the receiver's clock is
equally inaccurate?

Answer: each clock can drift 20 ppm × 86,400 s ≈ 1.7 s. The two may drift in opposite directions, so the window
must cover about ±3.5 s. Radio protocols resynchronise on every exchange for this reason: it keeps the window, and
the energy spent listening, small.`,
    ],
    quiz: [
      {
        q: 'A register write to a peripheral has no effect and reads back zero. The address is correct. What is the most likely cause?',
        kind: 'arch',
        choices: [
          {
            t: "The peripheral's clock gate or power enable is off",
            ok: true,
            why: "Without a clock, the register's flip-flops can't capture the value you wrote.",
          },
          {
            t: 'The register is volatile, so the value written was not retained',
            why: "`volatile` is a C type qualifier that affects the compiler. It isn't a hardware property, and it doesn't discard writes.",
          },
          {
            t: 'The CPU is running too fast for the peripheral to capture the write',
            why: "The bus protocol handles speed differences with wait states. A write isn't silently dropped for being fast.",
          },
        ],
      },
      {
        q: 'Why can a UART link fail when one end heats up, although both ends are set to the same baud rate?',
        kind: 'circuit',
        choices: [
          {
            t: 'An RC oscillator drifts with temperature, so the bit times stop matching',
            ok: true,
            why: 'The configured divisor is still the same, but the clock it divides has changed, and the baud rate is one divided by the other.',
          },
          {
            t: 'Heat raises the resistance of the wire enough to attenuate the signal',
            why: 'Copper resistance changes by a fraction of an ohm over this range. That is far too little to affect logic levels.',
          },
          {
            t: 'The divisor register loses its value at high temperature',
            why: 'Registers hold their contents across the whole operating range. The part that moves with temperature is the analogue oscillator.',
          },
        ],
      },
      {
        q: 'What does a PLL do to the accuracy of its reference?',
        kind: 'concept',
        choices: [
          {
            t: 'It preserves it: the output has the same fractional error',
            ok: true,
            why: 'The loop locks the output to a fixed ratio of the reference, so an error in ppm carries through unchanged.',
          },
          {
            t: 'It improves it, because the loop filter removes the error',
            why: 'The loop does filter short-term jitter. But a reference that is 1 % fast still produces an output that is 1 % fast.',
          },
          {
            t: 'It multiplies the fractional error by the multiplication factor',
            why: "The absolute error in hertz does scale up. The fractional error, which is what baud rates care about, doesn't.",
          },
        ],
      },
      {
        q: 'Why is 32.768 kHz used for real-time clock crystals?',
        kind: 'concept',
        choices: [
          {
            t: 'It is 2^15 Hz, so a 15-stage binary divider yields exactly 1 Hz',
            ok: true,
            why: 'Because the frequency is a power of two, a plain ripple counter is all it takes to produce seconds.',
          },
          {
            t: 'It is the lowest frequency at which a quartz crystal can be made to oscillate',
            why: 'Lower-frequency resonators exist, so this is not a physical floor. The value was chosen for the divider arithmetic and for low power.',
          },
          {
            t: 'It divides exactly into the common UART baud rates',
            why: "Standard baud rates are multiples of 300, and those don't divide evenly from this frequency.",
          },
        ],
      },
      {
        q: 'Firmware lowers the CPU clock from 80 MHz to 20 MHz to save power, and the UART output becomes garbage. Why?',
        kind: 'code',
        choices: [
          {
            t: 'The baud divisor was computed for the old clock and not recalculated',
            ok: true,
            why: 'The baud rate is the clock divided by the divisor. A quarter of the clock with the same divisor gives a quarter of the baud rate.',
          },
          {
            t: 'UARTs cannot run from a clock below 80 MHz',
            why: 'A UART only needs a clock comfortably above the baud rate, and 20 MHz is ample for 115,200.',
          },
          {
            t: 'The transmit pin loses its function select when the clock changes',
            why: "Pin multiplexing doesn't depend on the clock frequency, so the pin keeps its function.",
          },
        ],
      },
      {
        q: 'Which peripheral is most reasonably clocked from a separate low-power RC oscillator rather than the main system clock?',
        kind: 'arch',
        choices: [
          {
            t: 'The watchdog',
            ok: true,
            why: 'It has to keep running in the cases where the main clock lets you down: if that clock fails, if the system clock is misconfigured, and in sleep modes.',
          },
          {
            t: 'The USB interface',
            why: 'USB requires timing accurate to a small fraction of a percent. A low-power RC is nowhere near that.',
          },
          {
            t: 'The CPU core',
            why: "Running the CPU at tens of kilohertz is possible, but it's a deliberate low-power mode and not the normal arrangement.",
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 7
  {
    id: 'mcu-interrupts',
    title: 'Interrupts and interrupt service routines',
    minutes: 50,
    summary:
      "How hardware forces the CPU to stop what it's doing, what it saves for you, what it doesn't, and the rules that keep handlers from breaking the rest of the program.",
    skills: ['mcu-sk-irq'],
    blocks: [
      `## Why polling is not enough

So far your programs have found out about events by checking for them: each time round the main loop, you look at a
status bit and ask "has a byte arrived yet?". That's called **polling**, and it works as long as the loop comes
round often enough.

Let's see when it stops working. A UART at 115,200 baud delivers a byte every 87 µs. Suppose your main loop takes
4 ms per pass because it also updates a display. In those 4 ms, 46 bytes arrive, and the UART's receive register
only holds one. If the loop is the only thing reading the UART, you keep one byte and lose the rest.

You can't fix that by polling faster, because the display update is what takes the time. What you need is for the
hardware to signal the event, and for the CPU to respond to it without the main loop knowing. That mechanism is an
**interrupt**: the peripheral makes the CPU stop what it's doing, run a short function called a **handler**, and
then carry on where it left off. You need it whenever events arrive faster than the main loop comes round to check
for them.`,

      `## How an interrupt works

Think of an **interrupt** as a function call that hardware starts instead of your code. Here is the sequence:

1. A peripheral raises a request line.
2. If the request is enabled and has sufficient priority, the CPU finishes the current instruction.
3. The CPU saves enough state to resume later.
4. It jumps to a handler, whose address it looks up in a table.
5. When the handler returns, the saved state is restored and the interrupted code continues, unaware that anything
   happened.

Each of those steps has details that matter, so we'll take them in order: what "enabled" means, where the table is,
and what "enough state" is.

### Three bits per source, in three places

"Enabled" is not one switch. A request passes through a chain of them, held in three different places: the
peripheral, the interrupt controller and the CPU.

| State | Where it lives | Meaning |
|---|---|---|
| **Flag** (event) | Peripheral status register | The event happened. Usually W1C or cleared by reading data |
| **Enable** (local) | Peripheral interrupt-enable register | Let this flag raise the peripheral's request line |
| **Enable** (controller) and **priority** | Interrupt controller (NVIC on Cortex-M) | Let this request line reach the CPU, and at what urgency |
| **Pending** | Interrupt controller | A request has arrived and is waiting for its turn |
| **Global mask** | CPU (PRIMASK on Cortex-M, \`mstatus.MIE\` on RISC-V) | All maskable interrupts held off |

An interrupt fires only when the whole chain is open. That gives you a method for the day a handler "never runs":
walk the chain with a debugger, one link at a time. Is the flag set? Is the local enable set? Is it pending in the
controller? Is it enabled there? Is the global mask clear? Is something of equal or higher priority already running?

### The vector table

Once a request gets through, the CPU needs to know which function to run. The **vector table** answers that. It's
an array of handler addresses at a known location, and entry *n* belongs to exception *n*.

The CPU doesn't search, and it doesn't call a dispatcher. On Cortex-M it reads the entry and loads it into PC. On
Cortex-M the table also holds the initial stack pointer and the reset handler, so it doubles as the boot record (see
the boot lesson).

### What the hardware saves

The interrupted code has live values in registers, and it will need them back when it resumes. Something must
preserve them. The two architectures in this course divide that work very differently.

- **Arm Cortex-M**: the hardware pushes eight words onto the current stack (r0 to r3, r12, LR, PC and the status
  register) and loads LR with a special marker value. Those eight are the registers the C calling convention lets a
  function overwrite. Since they are already saved, **a handler is an ordinary C function**. Returning to the
  marker value triggers the unstacking.
- **RISC-V**: the hardware saves almost nothing on the stack. It copies PC to the \`mepc\` register, records the
  cause in \`mcause\`, disables interrupts, and jumps to the address in \`mtvec\`. **Software** must save and
  restore every register it uses. The compiler does that for functions marked \`__attribute__((interrupt))\`, or an
  assembly stub does it.

### One interrupt, step by step

Let's put real numbers on that. A Cortex-M0+ is running main code from the 2026 eCTF layout (vector table at
\`0x0000_6000\`, so VTOR = \`0x0000_6000\`). It has just finished the 2-byte instruction at \`0x0000_61A4\`, and SP
(the main stack pointer) is \`0x2020_7FE0\`.

Now peripheral interrupt number 2 becomes pending. It is enabled, and nothing of equal or higher priority is
running. The addresses are invented for the example. The sequence is what the architecture defines.

\`\`\`
 1  Stack 8 words below SP (hardware, no instructions executed):
        0x2020_7FDC  xPSR   flags and state of the interrupted code
        0x2020_7FD8  PC     0x0000_61A6   <- where to resume: the NEXT instruction
        0x2020_7FD4  LR     main code's own link register
        0x2020_7FD0  r12
        0x2020_7FCC  r3
        0x2020_7FC8  r2
        0x2020_7FC4  r1
        0x2020_7FC0  r0                   <- SP is now 0x2020_7FC0
 2  Exception number = 16 + 2 = 18.  Vector address = VTOR + 4 x 18 = 0x0000_6048.
    Read that word: 0x0000_6231  (bit 0 set = Thumb)  ->  PC = 0x0000_6230
 3  LR = 0xFFFF_FFF9 (a marker, not an address); the core is now in handler mode.
 4  Your handler runs as an ordinary function. It must clear the peripheral's flag.
 5  The handler returns by loading 0xFFFF_FFF9 into PC. The core recognises the marker,
    pops the 8 words, SP is 0x2020_7FE0 again, PC = 0x0000_61A6. Main code continues.
\`\`\`

Two things to notice. Thirty-two bytes of stack (eight words of four bytes) were used before the first handler
instruction ran. And r4 to r11 were not saved: if the handler uses them, its compiled prologue pushes them, as any
function's would.

Now the same event on a RISC-V core in machine mode, interrupted at \`pc = 0x4200_1A3C\` by the machine timer.
Compare how little the hardware does:

\`\`\`
 1  mepc    <- 0x4200_1A3C         the instruction to resume at
 2  mcause  <- 0x8000_0007         top bit = interrupt, code 7 = machine timer
 3  mstatus: MPIE <- MIE (1), MIE <- 0     further interrupts are now off
 4  pc      <- handler address from mtvec
    sp is unchanged, no memory was written, a0-a7/t0-t6/ra still hold main code's values.
 5  The handler's first instructions must save every register it will use.
 6  mret:   pc <- mepc, MIE <- MPIE
\`\`\`

Both architectures get this same treatment, in more detail, in their own lessons at the end of this section.`,

      {
        t: 'widget',
        name: 'interrupt-flow',
        props: { arch: 'cortex-m' },
        title: 'Interrupt on a Cortex-M',
        caption:
          'Step from the pending request to the first handler instruction. As you go, count the memory writes that happen before any of your code runs.',
      },
      {
        t: 'widget',
        name: 'interrupt-flow',
        props: { arch: 'riscv' },
        title: 'The same event on RISC-V',
        caption: 'Compare this with the Cortex-M run. Which registers did hardware save this time, and where?',
      },

      `### Latency: how long until the handler starts

The whole point of an interrupt is a fast response, so how fast is it? **Interrupt latency** is the time from the
request to the first instruction of the handler. Four things add up to it:

1. Finishing or abandoning the current instruction.
2. Hardware entry (stacking and vector fetch). This is of the order of a dozen or so clock cycles on Cortex-M
   parts. The exact figure is in the core's documentation and assumes zero-wait-state memory.
3. Any time interrupts are **masked** by software. This is usually the largest term, and it is entirely under your
   control: the longest critical section in the whole program is your worst-case latency.
4. Any higher- or equal-priority handler that is already running.

### Priority and nesting

Item 4 raises a question: what happens when a second request arrives while a handler is running? Each interrupt has
a **priority**, and the priority decides.

A request of **higher** priority than the running handler preempts it. That's called **nesting**. A request of
equal or lower priority waits, pending. Equal priority never preempts: two interrupts at the same level take turns.

One thing trips people up. On Cortex-M a *lower number* is a *higher* priority. Cortex-M0+ parts such as the
MSPM0L2228 have 2 priority bits (4 levels). Cortex-M4 parts have between 3 and 8 bits, chosen by the chip maker.

### Rules for handlers

Everything above leads to four rules. Each one comes from something you've now seen.

1. **Clear the cause.** If the flag that requested the interrupt is still set on return, the handler is entered
   again immediately, forever. Main code never runs.
2. **Be short.** While a handler runs, everything of equal or lower priority waits. Copy the data, set a flag or
   push to a queue, and leave. Parsing, printing, and anything with a loop of unknown length belong in main code or
   a task.
3. **Never block.** No delays, no waiting for another interrupt, no mutexes.
4. **Treat shared data as dangerous.** Any variable written in a handler and read in main code (or the reverse) can
   change between two instructions of the main code. Declare it \`volatile\` so the compiler re-reads it. That alone
   doesn't make multi-step updates safe.`,

      {
        t: 'code',
        lang: 'c',
        status: 'reviewed',
        caption:
          'The standard shape that follows from those rules: the handler captures the data, and the main loop processes it',
        code: R`#include <stdint.h>
#include <stdbool.h>

#define RX_BUF_SIZE 64u                 /* power of two */

static volatile uint8_t  rx_buf[RX_BUF_SIZE];
static volatile uint32_t rx_head;       /* written only by the ISR  */
static volatile uint32_t rx_tail;       /* written only by main     */

void uart_rx_isr(void)
{
    uint8_t  byte = (uint8_t)UART_DATA;             /* read clears the request */
    uint32_t next = (rx_head + 1u) & (RX_BUF_SIZE - 1u);

    if (next != rx_tail) {                          /* drop the byte if full */
        rx_buf[rx_head] = byte;
        rx_head = next;
    }
}

bool uart_get(uint8_t *out)
{
    if (rx_tail == rx_head) {
        return false;                               /* empty */
    }
    *out = rx_buf[rx_tail];
    rx_tail = (rx_tail + 1u) & (RX_BUF_SIZE - 1u);
    return true;
}`,
        explain: [
          {
            lines: '6-8',
            md: 'This is a ring buffer with one writer per index. The ISR only writes `rx_head`, and main only writes `rx_tail`. That split is what makes it safe without a lock. Each index is a single aligned 32-bit word, which a 32-bit CPU loads or stores in one instruction, so neither side ever sees a half-updated index.',
          },
          {
            lines: '12',
            md: 'Reading the data register pops the byte and, on most UARTs, removes the interrupt request. That is rule 1 (clear the cause), so do it first.',
          },
          {
            lines: '15-18',
            md: "The order here matters. The data byte is stored *before* the index is advanced, so main code can't see the new slot until it has been filled.",
          },
          {
            lines: '23-28',
            md: 'Main reads `rx_head` once. If the ISR runs right after that read, nothing breaks: main sees the extra byte on its next call.',
          },
        ],
      },

      {
        t: 'predict',
        q: "A timer handler does its work but does not clear the timer's EXPIRED flag. The timer is in auto-reload mode with a 1 s period. What does the system do after the first expiry?",
        choices: [
          {
            t: 'The handler runs once per second as intended; flags clear on exit',
            why: 'Ask what clears a flag in a peripheral register. Check the access type the register table gives it: does leaving a handler count as a write?',
          },
          {
            t: 'The handler is re-entered immediately on every return; main code stalls',
            ok: true,
            why: 'The flag is still set, so the request line stays asserted. The interrupt is pending again the moment the handler returns.',
          },
          {
            t: 'The handler runs once and never again',
            why: 'For the handler never to run again, the request would have to go away. Here nothing makes it go away.',
          },
        ],
        reveal:
          "This is the most common first-interrupt bug. The symptom looks like a hang: whenever you halt the debugger, it's inside the handler. A stuck handler also starves the watchdog feed in main code, so the next thing you see may be a watchdog reset loop.",
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'printf in a handler',
        md: "Formatted output breaks three of the rules at once. It can take milliseconds. It may take a lock that the interrupted code already holds. And it usually depends on another interrupt (UART TX) that can't run while your handler does. The result works on the bench and deadlocks in the field. Set a flag in the handler and print from main code.",
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Interrupt or polling?',
        md: 'Use an interrupt when the event is rare relative to the main loop, or when it must be answered faster than the loop period. Poll when the event rate is high and regular (a tight sampling loop), or when the code must be simple enough to verify by inspection, as in a small bootloader. With no interrupts there are no concurrency bugs.',
      },

      {
        t: 'exercise',
        prompt: `A system has three interrupt sources. Their handlers take: A (highest priority) 20 µs, B 150 µs, C (lowest) 400 µs. Main code masks all interrupts for at most 50 µs. Hardware entry time is negligible. What is the worst-case delay, in µs, from B's request to the *start* of B's handler? Assume A can occur at most once in that interval, and that a lower-priority handler is preempted by a higher-priority request.`,
        hints: [
          'Take the four items one at a time (A, C, the masked section, B itself). For each, ask: can it be running, and unstoppable by B, at the moment B is requested?',
          'C has lower priority than B, so a running C handler is preempted and adds no delay. What about A? And what about code that has masked all interrupts?',
          'Two things can delay B: the longest masked section, and the higher-priority handler A running first. In the worst case both happen, one after the other.',
        ],
        answer: { type: 'number', value: 70, tol: 0, unit: 'µs' },
        solution: `Go through what can hold B off. B waits for the masked section (up to 50 µs), and for A if A becomes pending in the same window (20 µs). C doesn't delay B, because B preempts it. So the worst case is 50 + 20 = **70 µs**.

Priority is what keeps C out of that sum. If the priorities were all equal, B could also wait for all of C: 470 µs.`,
      },

      `## Going further: reading a 64-bit counter on a 32-bit CPU

A 32-bit CPU keeps a 64-bit millisecond counter that a tick interrupt increments. Main code reads it with
\`uint64_t now = ticks;\`. Explain how \`now\` can come out wrong by about 49.7 days, and give two fixes.

Answer: the read is two 32-bit loads. Suppose the tick increments the counter from \`0x00000000_FFFFFFFF\` to
\`0x00000001_00000000\` between them. Main then combines the old low word with the new high word, or the reverse,
and is off by 2³² ms.

There are two fixes. Mask the interrupt around the read. Or read high, low, then high again, and retry if the two
high words differ.

This is the "shared data hazard" in its smallest form. The RTOS section generalises it.`,
    ],
    quiz: [
      {
        q: "A UART receive handler never runs. In the debugger you find: the UART's RX flag is set, its receive interrupt-enable bit is set, the interrupt is **not** shown as pending in the interrupt controller, and the global mask is clear. Where is the chain broken?",
        kind: 'arch',
        choices: [
          {
            t: 'Peripheral to controller: the code enabled a different interrupt number',
            ok: true,
            why: "Walk the chain. The flag and the local enable together assert the request line. If the controller doesn't show it pending on the line you're watching, then you're watching (and have enabled) the wrong line.",
          },
          {
            t: 'At the CPU: a higher-priority handler must be running and holding this one off',
            why: "A request held off by priority still shows as pending in the controller while it waits. Here it isn't pending at all.",
          },
          {
            t: 'In the handler: it does not clear the flag, so the controller ignores new requests',
            why: "If the handler didn't clear its flag, it would run over and over. This one hasn't run even once, so the flag isn't the problem.",
          },
          {
            t: 'In the vector table: the entry points at the wrong function',
            why: 'A wrong vector would mean the wrong code runs when the interrupt is taken. Here no interrupt is taken, because nothing is pending.',
          },
        ],
      },
      {
        q: 'On a Cortex-M, why can an interrupt handler be written as a plain C function?',
        kind: 'arch',
        choices: [
          {
            t: 'Hardware stacks exactly the registers a C function may overwrite',
            ok: true,
            why: 'r0 to r3, r12, LR, PC and the status word are saved on entry and restored on return. That matches the caller-saved set, so the handler needs nothing special.',
          },
          {
            t: 'The compiler detects handlers by name and adds save code',
            why: 'Handler names are only a link-time convention for filling the vector table. The compiler generates no extra code for them.',
          },
          {
            t: 'Handlers run on a separate CPU core',
            why: 'The same core runs them. It borrows the current context and puts it back afterwards.',
          },
        ],
      },
      {
        q: 'What must a RISC-V trap handler do that a Cortex-M handler does not?',
        kind: 'arch',
        choices: [
          {
            t: 'Save and restore, in software, the registers it uses',
            ok: true,
            why: 'RISC-V hardware records only the PC and the cause, in CSRs. It leaves the integer registers untouched, so the handler has to look after them.',
          },
          {
            t: 'Look up its own address in the vector table before it can start',
            why: 'By the time the handler is running, the jump to it has already happened. There is nothing left to look up.',
          },
          {
            t: 'Re-enable the peripheral clock, which trap entry switches off',
            why: "Taking an interrupt doesn't affect clock gating on either architecture.",
          },
        ],
      },
      {
        q: 'Which is the best division of work for a UART receive interrupt?',
        kind: 'code',
        choices: [
          {
            t: 'Handler copies the byte to a ring buffer; main code parses messages',
            ok: true,
            why: 'The handler stays short and bounded. Parsing can then take as long as it needs in main code without blocking other interrupts.',
          },
          {
            t: 'Handler parses the complete message and calls the command function',
            why: 'How long a command takes to execute is unbounded, and for all that time it would hold off every equal- or lower-priority interrupt.',
          },
          {
            t: 'Handler disables the UART until main code has time to read the byte',
            why: 'Bytes that arrive while the UART is disabled are lost, and losing bytes is the problem the interrupt was meant to solve.',
          },
        ],
      },
      {
        q: 'A flag `volatile bool ready` is set in a handler. Main code does `if (ready) { ready = false; process(); }`. What can go wrong?',
        kind: 'code',
        choices: [
          {
            t: 'An event arriving between the test and the clear is lost',
            ok: true,
            why: 'If the handler sets the flag again in the gap, the clear overwrites it and one event is lost. A counter or a queue avoids this.',
          },
          {
            t: 'Nothing: `volatile` makes the test and the clear one atomic step',
            why: "The qualifier forces real loads and stores. It doesn't join them into one indivisible step.",
          },
          {
            t: 'The compiler removes the test because the flag is never set in main code',
            why: "That's the failure you get when the qualifier is missing. Here it is present, so the load is kept.",
          },
        ],
      },
      {
        q: 'What usually dominates worst-case interrupt latency in a real firmware project?',
        kind: 'concept',
        choices: [
          {
            t: 'The longest stretch of code that runs with interrupts masked',
            ok: true,
            why: 'Hardware entry is a fixed handful of cycles. Software masking can be as long as the code makes it.',
          },
          {
            t: 'The time to fetch the vector from flash',
            why: "That's one memory read, which is a tiny fixed cost.",
          },
          {
            t: 'The size of the vector table, which the core must search',
            why: "The core indexes the table directly and doesn't search it, so the table's size has no effect on lookup time.",
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 8
  {
    id: 'mcu-timers-watchdog',
    title: 'Timers, counters and watchdogs',
    minutes: 50,
    summary:
      'A timer is a counter with a clock. From that one idea we get delays, PWM, input measurement, the system tick, and the supervisor that resets a hung system.',
    skills: ['mcu-sk-timer', 'mcu-sk-wdt'],
    blocks: [
      `## What a timer peripheral is for

Picture what a motor controller has to do with time. It may need a 1 kHz control loop, a 20 kHz PWM for the motor, a
measurement of a pulse width that varies from 1 to 2 ms, and a guarantee that the motor is switched off within
100 ms if the firmware ever hangs.

A software delay loop can do none of these accurately. One type of peripheral, the timer, does all four.

A **timer** is a counter driven by a clock, with hardware around it that reloads, compares and captures the count.
It produces periodic interrupts, PWM outputs and pulse measurements with an accuracy a software delay loop can't
reach. And as a watchdog, it resets firmware that has hung.`,

      `## How a timer is built

At its centre, a **timer** is a register that increments (or decrements) once per clock edge. Everything else is
built around that counter. There are five pieces, and each one adds one capability:

- **Prescaler**: divides the input clock before it reaches the counter, so the counter ticks more slowly. With a
  prescaler setting of P, the counter clock is f_clk / (P + 1) on most chips. (The +1 is there because a register
  value of 0 means "divide by 1". Check your part.)
- **Auto-reload (period) register**: when the counter reaches this value, the counter restarts and an *update*
  (overflow) event is raised. Counting 0…ARR takes ARR + 1 ticks, because 0 is one of the counts.
- **Update period**: put the two together and you get T = (PSC + 1) × (ARR + 1) / f_clk.
- **Compare channel**: a register that is continuously compared with the counter. On a match it can set a flag,
  raise an interrupt, or change an output pin in hardware.
- **Capture channel**: this works the other way round. On an edge at an input pin, the current counter value is
  copied into the capture register in hardware. The timestamp is exact to one counter tick, no matter how late the
  software reads it.

### PWM from a compare channel

Here's how the motor's 20 kHz PWM comes out of those pieces. Let the counter run 0…ARR over and over. Drive the pin
high at reload and low on compare match. The pin is then high for CCR counts (CCR is the compare register's value)
out of every ARR + 1:

- frequency = f_cnt / (ARR + 1)
- duty = CCR / (ARR + 1)
- resolution = ARR + 1 steps

Notice that ARR + 1 appears in both the frequency and the resolution, so the two trade against each other. With an
80 MHz counter clock and a 20 kHz PWM, ARR + 1 = 4000 steps (just under 12 bits). At 200 kHz it is 400 steps. The
ESP32 LEDC peripheral exposes the same trade-off as "duty resolution versus frequency".

### Measuring with capture

The pulse-width measurement uses the capture channel. Timestamp the rising edge, then the falling edge. The
difference × the counter tick is the pulse width.

What if the counter wraps round between the two edges? Subtract the two values as unsigned numbers of the counter's
width, and a single wrap between the edges cancels out.

### The system tick

An RTOS or a \`millis()\` function needs a periodic interrupt, and that is one more job for a timer. Cortex-M cores
include a dedicated 24-bit down-counter for it, called **SysTick**, so the same OS code works on any vendor's chip.
RISC-V defines \`mtime\` and \`mtimecmp\` for the same purpose.

The ESP32 family does it differently. On the original ESP32, ESP-IDF's default FreeRTOS tick source is one of the
Xtensa core's own cycle-count timers. On the S3, C3 and C6 it is a peripheral called SYSTIMER (see the tick-timer
options in the FreeRTOS component's Kconfig).`,

      {
        t: 'widget',
        name: 'timer-lab',
        props: { mode: 'timer' },
        title: 'Clock, prescaler, counter, compare',
        caption:
          "Set up a 1 ms update period from the given clock. Then find a second prescaler/reload pair that gives the same period, and say which you'd prefer and why.",
      },

      `## Worked example: choosing the prescaler and reload values

Let's work out the 1 kHz control loop. The clock is 32 MHz (the CPU clock used by the 2026 eCTF reference design),
the timer is 16 bits wide, and we want a 1 kHz update interrupt.

1. **Find the total division.** 32,000,000 / 1,000 = 32,000. The prescaler and the reload between them have to
   divide by that much, and there's more than one way to split it.
2. **Option A: PSC = 0, ARR = 31,999.** That fits in 16 bits, and it gives the finest possible compare resolution
   (31.25 ns per count).
3. **Option B: PSC = 31, ARR = 999.** The counter now ticks in exact microseconds, which makes compare values
   readable.

Now a slower case, a 2 Hz blink. The division needed is 16,000,000, and that doesn't fit in 16 bits without a
prescaler. PSC = 499 gives a 64 kHz counter, and ARR = 31,999 then gives 0.5 s.

Always check the +1s and the register widths against the reference manual. They're the usual source of periods that
are off by one count or one factor of two.`,

      {
        t: 'widget',
        name: 'c-lab',
        title: 'C lab: poll a timer flag',
        props: {
          title: 'Three timer periods, by polling',
          prompt: `Use Bench-MCU TIMER0 (base \`0x4000_2000\`; the predefined header declares \`TIM_CTRL\`, \`TIM_LOAD\`, \`TIM_COUNT\`, \`TIM_STATUS\`).

- \`TIM_CTRL\`: bit 0 \`ENABLE\`, bit 1 \`AUTO_RELOAD\`
- \`TIM_STATUS\`: bit 0 \`EXPIRED\`, **write 1 to clear**

Complete \`wait_period()\` so that it blocks until the timer expires and then acknowledges the flag. \`main\` toggles pin 0 once per period, three times. If you forget to clear the flag, the second and third waits return at once; the program still prints the right text, so read the hint about how to see the difference.

Bench-MCU advances one simulated tick per executed statement; timing here is illustrative, not cycle-accurate.`,
          starter: R`#include <stdint.h>
#include <stdio.h>

#define TIM_ENABLE       (1u << 0)
#define TIM_AUTO_RELOAD  (1u << 1)
#define TIM_EXPIRED      (1u << 0)

static uint32_t polls;

static void wait_period(void)
{
    /* TODO: loop until EXPIRED is set, counting iterations in polls,
       then clear the flag the way a W1C bit must be cleared. */
}

int main(void)
{
    int i;

    GPIO_DIR = (1u << 0);
    TIM_LOAD = 40u;
    TIM_CTRL = TIM_ENABLE | TIM_AUTO_RELOAD;

    for (i = 0; i < 3; i++) {
        wait_period();
        GPIO_TOGGLE = (1u << 0);
    }
    TIM_CTRL = 0u;

    printf("toggles=3 waited=%d\n", polls >= 30u ? 1 : 0);
    return 0;
}
`,
          solution: R`#include <stdint.h>
#include <stdio.h>

#define TIM_ENABLE       (1u << 0)
#define TIM_AUTO_RELOAD  (1u << 1)
#define TIM_EXPIRED      (1u << 0)

static uint32_t polls;

static void wait_period(void)
{
    while ((TIM_STATUS & TIM_EXPIRED) == 0u) {
        polls++;
    }
    TIM_STATUS = TIM_EXPIRED;
}

int main(void)
{
    int i;

    GPIO_DIR = (1u << 0);
    TIM_LOAD = 40u;
    TIM_CTRL = TIM_ENABLE | TIM_AUTO_RELOAD;

    for (i = 0; i < 3; i++) {
        wait_period();
        GPIO_TOGGLE = (1u << 0);
    }
    TIM_CTRL = 0u;

    printf("toggles=3 waited=%d\n", polls >= 30u ? 1 : 0);
    return 0;
}
`,
          tests: [
            {
              name: 'waits for three real expiries and leaves pin 0 high',
              regs: { GPIO_OUT: 0x0001 },
              stdoutIncludes: 'toggles=3 waited=1',
              noWarning: 'write-1-to-clear',
            },
            {
              name: 'stopped after 105 ticks: only two 40-tick periods have passed, so pin 0 has toggled twice and is low',
              ticks: 105,
              regs: { GPIO_OUT: 0x0000 },
            },
          ],
          hints: [
            'What does the hardware change when the period ends, and where can your code see it? What must your code do so that the *next* period can be told apart from this one?',
            'The loop condition is "flag bit is still 0". Mask the status register with `TIM_EXPIRED` before comparing.',
            'Put `polls++` in the loop body. The final `waited=1` is only printed if the three waits together polled at least 30 times, which they cannot do unless each wait really spans a timer period.',
            'To clear a write-1-to-clear bit, assign the mask: `TIM_STATUS = TIM_EXPIRED;`. Writing 0 does nothing.',
          ],
          explain:
            'With a 40-tick period and three waits, a correct program polls far more than 30 times, and the second test stops the simulation part-way to check that the toggles really are a period apart. If the flag is never cleared, only the first wait blocks. On real hardware the same bug shows as a "delay" that works once and then returns instantly. `TIM_STATUS |= TIM_EXPIRED;` is rejected by the first test: it happens to work on this register, which has a single flag, but a read-modify-write of a W1C register writes back every flag that was set and clears them all.',
        },
      },

      `## The watchdog

That leaves the fourth requirement: switching the motor off if the firmware hangs. And firmware does hang. A loop
waits for a flag that never comes, a pointer is corrupted, a peripheral locks up after an ESD strike.

The difficulty is that hung firmware can't rescue itself, so the rescue has to come from hardware. A **watchdog
timer (WDT)** is a counter that resets the chip when it expires. Healthy firmware restarts it periodically, which is
called "feeding" or "kicking" the watchdog. If the firmware stops doing that, the reset happens without any software
cooperating.

A good watchdog has four properties:

- **Independent clock**, so it survives failure of the main oscillator.
- **Hard to disable** once started. Some can be locked until the next reset.
- **Windowed** operation: a feed that comes *too early* also causes a reset. This catches firmware that is stuck in
  a tight loop which happens to include the feed.
- **Reset cause** recorded in a status register, so that the next boot can log "this was a watchdog reset".

On the course platforms: the MAX78000 has two watchdog instances, and the MSPM0L2228 has a windowed watchdog
(WWDT0). ESP-IDF runs both an interrupt watchdog and a task watchdog on top of hardware timers. Timeout ranges and
lock behaviour differ per chip, so read the watchdog chapter of the reference manual before you rely on one.`,

      {
        t: 'widget',
        name: 'timer-lab',
        props: { mode: 'watchdog' },
        title: 'Watchdog timeline',
        caption:
          'Make the system hang at different points and watch when the reset comes. Then enable the window and try feeding too early.',
      },

      {
        t: 'predict',
        q: 'To make sure the watchdog is fed reliably, a developer moves the feed into a 10 ms timer interrupt. The main loop later deadlocks waiting on an I2C device. What happens?',
        choices: [
          {
            t: 'The watchdog resets the system within one timeout period',
            why: 'The watchdog only fires if the feeding stops. What is still running while the main loop is stuck?',
          },
          {
            t: 'Nothing: the interrupt keeps feeding and the system stays hung',
            ok: true,
            why: 'Interrupts keep running while main code is stuck in a loop. The feeds keep coming, so as far as the watchdog can tell the system is healthy.',
          },
          {
            t: 'The timer interrupt stops because main code is blocked',
            why: "Interrupts preempt main code whatever it is doing. That's their purpose.",
          },
        ],
        reveal:
          'A feed has to be evidence that the thing you care about is making progress. A timer interrupt proves only that the timer works. This is the classic watchdog anti-pattern.',
      },

      `### Feeding strategy

So where should the feed go? The rule from that prediction is that a feed must prove real work got done. These five
practices follow from it:

- Feed from **one place**, at the end of a complete pass of the main loop, after the work is done.
- In a multi-task system, have each task set a "still alive" bit when it completes a cycle. A supervisor feeds the
  watchdog only when **all** the bits are set, then clears them.
- Choose the timeout from what the system needs. It must be longer than the worst legitimate loop time (including
  flash erases) and shorter than the time in which a hang becomes dangerous.
- Do not feed inside long blocking loops "to keep it happy". Give those loops their own timeout and error path.
- On every boot, read the reset cause, and count the watchdog resets. A product that silently reboots daily has a
  bug.`,

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Disabling the watchdog "for now" during development',
        md: 'Code written without a watchdog accumulates long blocking calls, because nothing objects to them. Turn the watchdog on a week before release and you get dozens of resets and no time to fix their causes. Keep it enabled from the first day, with a generous timeout, and pause it only while halted in the debugger (most chips have a debug-freeze option for this).',
      },

      {
        t: 'callout',
        kind: 'security',
        title: "A watchdog reset is also an attacker's tool",
        md: 'A reset restarts the boot sequence, which is the favourite target for glitching, and it leaves RAM contents intact. So an attacker who can cause hangs can cause unlimited boot attempts. To defend against that, count consecutive abnormal resets in non-volatile storage, and slow down or lock out after too many. Verify it by forcing resets and checking that the delay really increases.',
      },

      {
        t: 'exercise',
        prompt: `A 16-bit timer is clocked at 48 MHz. You need a PWM frequency of exactly 25 kHz with no prescaler (PSC = 0). What value goes in the auto-reload register, given that the counter counts from 0 to ARR inclusive?`,
        hints: [
          'Start with one PWM period. How many counter ticks fit into it at this clock?',
          'Counts per PWM period = 48,000,000 / 25,000. Is that the number to write, given that the counter also spends one tick on the value 0?',
          'Counting 0…ARR is ARR + 1 counts, so ARR is one less than the number of counts per period.',
        ],
        answer: { type: 'number', value: 1919, tol: 0 },
        solution: `One period needs 48,000,000 / 25,000 = 1920 counts. The counter counts from 0, so 1920 counts means **ARR = 1919**. That gives 1920 duty steps (almost 11 bits).

What if you wrote 1920 by mistake? You'd get 24,987 Hz. That is a 0.05 % error, which nobody notices on a motor and which breaks a protocol that expects exact timing.`,
      },

      `## Going further: one watchdog, two timing requirements

A product has a main loop that normally takes 5 ms but takes up to 600 ms when it erases a flash page. Safety
analysis says a hang must be detected within 200 ms. A single watchdog timeout can't satisfy both. Propose a design.

One answer: split the erase into steps that return to the main loop between pages, so that the loop time is bounded
by one page erase. If one page erase alone exceeds 200 ms, put the outputs into their safe state before starting the
erase, lengthen the timeout only for that phase, and restore it afterwards.

What you must not do is feed blindly inside the erase routine. That removes the protection during the very operation
most likely to hang.`,
    ],
    quiz: [
      {
        q: 'A timer has f_clk = 1 MHz, PSC = 9, ARR = 999, counting 0 to ARR. What is the update period?',
        kind: 'code',
        choices: [
          {
            t: '10 ms',
            ok: true,
            why: 'Use the update-period formula with the +1 on each value: (9 + 1) × (999 + 1) / 1,000,000 = 10,000 / 1,000,000 s.',
          },
          {
            t: '8.991 ms',
            why: 'This multiplies the raw register values without the +1 on each. Both the prescaler and the counter include the zero count.',
          },
          {
            t: '1 ms',
            why: 'This leaves out the prescaler, which divides the clock by ten before the counter sees it.',
          },
        ],
      },
      {
        q: 'Why does input capture give a more accurate timestamp than reading the counter in a GPIO interrupt handler?',
        kind: 'arch',
        choices: [
          {
            t: 'Hardware latches the count at the edge, whatever the interrupt latency',
            ok: true,
            why: 'The software can read the capture register as late as it likes. The number it reads is still the count at the moment of the edge.',
          },
          {
            t: 'Capture uses a faster clock than the counter, which adds resolution',
            why: 'Capture copies the same counter, running at the same clock. It creates no extra resolution.',
          },
          {
            t: 'Capture interrupts always have the highest priority',
            why: "Priority is configurable, and it isn't what makes the timestamp exact.",
          },
        ],
      },
      {
        q: 'You raise a PWM frequency by a factor of 10 while keeping the same counter clock. What happens to duty-cycle resolution?',
        kind: 'concept',
        choices: [
          {
            t: 'It drops by a factor of 10: a period holds a tenth of the counts',
            ok: true,
            why: 'Resolution equals the number of counter ticks per period, and a period ten times shorter holds a tenth as many ticks.',
          },
          {
            t: 'It is unchanged, because resolution depends only on the register width',
            why: 'The register width is only an upper limit. The steps you can use are set by the reload value.',
          },
          {
            t: 'It increases, because edges occur more often',
            why: "More frequent edges don't add counter states within each period.",
          },
        ],
      },
      {
        q: 'Which watchdog feed location gives the most meaningful protection in a single-loop firmware?',
        kind: 'code',
        choices: [
          {
            t: "Once, at the end of the main loop, after the pass's work is done",
            ok: true,
            why: 'A feed placed there proves that every part of the loop ran to completion.',
          },
          {
            t: 'In the periodic tick interrupt, so feeding is always on time',
            why: 'The tick keeps running when main code is stuck, so the feeds would continue and the hang would go undetected.',
          },
          {
            t: 'Before and after every function call, to be safe',
            why: 'With feeds scattered everywhere, a loop stuck in almost any small region of the code still feeds, and that hides the hang.',
          },
        ],
      },
      {
        q: 'What extra fault does a *windowed* watchdog detect compared with a simple one?',
        kind: 'concept',
        choices: [
          {
            t: 'Firmware that feeds too often, such as a runaway loop',
            ok: true,
            why: 'An early feed violates the window and causes a reset. So the watchdog can now detect "too fast" as well as "too slow".',
          },
          {
            t: 'Failure of the main oscillator, because the window is timed by a second clock',
            why: 'You deal with that by giving the watchdog an independent clock, and that works with or without a window.',
          },
          {
            t: 'A stack overflow, because the window check also inspects the stack pointer',
            why: 'Neither kind of watchdog observes memory. It detects an overflow only indirectly, if the overflow causes a hang.',
          },
        ],
      },
      {
        q: 'Two capture values from a 16-bit free-running counter are 0xFFF0 (rising edge) and 0x0010 (falling edge). The counter ticks at 1 MHz and wrapped once at most. What is the pulse width?',
        kind: 'code',
        choices: [
          {
            t: '32 µs',
            ok: true,
            why: 'Subtract as 16-bit unsigned values: (uint16_t)(0x0010 − 0xFFF0) = 0x0020 = 32 counts, and each count is 1 µs. The unsigned subtraction absorbs the wrap.',
          },
          {
            t: '65,504 µs',
            why: "That's what you get by subtracting the other way round. The falling edge came after the rising edge.",
          },
          {
            t: 'It cannot be determined because the counter wrapped',
            why: "A single wrap doesn't lose the information. Modular arithmetic at the counter's width handles it exactly.",
          },
        ],
      },
    ],
  },
] satisfies Lesson[];
