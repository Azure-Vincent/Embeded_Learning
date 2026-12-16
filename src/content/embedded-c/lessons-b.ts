// Embedded C, part B: registers, structs/unions/enums, volatile and const, static vs dynamic allocation.
import { C, clab, code } from './util.ts';
import { fieldLab, walkLab, dispatchLab } from './labs-extra.ts';
import type { Lesson } from '../../core/types.ts';

/* ------------------------------------------------------------------ lesson 5 */
const registers: Lesson = {
  id: 'ec-registers',
  title: 'Bit masking and register manipulation',
  minutes: 80,
  summary:
    "You'll set, clear, toggle and test single bits, update multi-bit fields without disturbing their neighbours, and learn to spot the registers where the usual idioms are wrong.",
  skills: ['ec-reg-bits', 'ec-reg-fields', 'ec-reg-w1c'],
  blocks: [
    `## Why a register write must leave the other bits alone

One peripheral register usually holds many independent settings. \`GPIO_OUT\` on Bench-MCU drives sixteen pins, and a
control register packs several fields into one word. So when you write to a register, you're almost never the only
user of it.

A driver that ignores this breaks whatever shares the register. Here's an example. On a board with LEDs on GPIO pins
3, 5 and 9, this function lights the LED you ask for and turns off the other two:`,
    code(
      C`
void led_on(uint32_t pin)
{
    GPIO_OUT = 1u << pin;
}
`,
      'pseudo',
      { caption: 'Call led_on(3) and LED 3 lights. Then call led_on(5): LED 5 lights and LED 3 goes dark.' },
    ),
    `Why does LED 3 go dark? Because \`=\` writes all 32 bits of the register. The value \`1u << 5\` has a 1 in bit 5 and
**zeros everywhere else**, and those zeros are written too.

A register shared by sixteen pins needs operations that change one bit and leave the other fifteen exactly as they
were. The technique for changing or testing some bits of a register without disturbing the rest is called **bit
masking**. In this lesson we'll cover those single-bit operations, then the same idea for multi-bit fields, and
finally the registers for which the usual idioms are wrong.

## How a partial update works: read, modify, write

The CPU can't store to part of a register. To change some of the bits it has to do three things: **read** the current
value, **modify** the bits you care about while the value sits in a CPU register, and **write** the whole value back.
You'll see this sequence called **read-modify-write**, or RMW for short. C's compound assignment operators express
exactly that:

| Goal | Idiom | Why it works |
|---|---|---|
| Set bit *n* | \`reg |= (1u << n);\` | OR with 1 forces a 1; OR with 0 keeps the old bit |
| Clear bit *n* | \`reg &= ~(1u << n);\` | the inverted mask has a 0 only at bit *n*; AND with 0 forces 0, AND with 1 keeps |
| Toggle bit *n* | \`reg ^= (1u << n);\` | XOR with 1 inverts; XOR with 0 keeps |
| Test bit *n* | \`if (reg & (1u << n))\` | every other bit is masked to 0, so the result is non-zero only if bit *n* is 1 |

The value \`(1u << n)\` in each row is the **mask**: a word with 1s at the bits you want to affect. And
\`reg |= mask\` is shorthand for \`reg = reg | mask\`, so it really is the three steps: one load from the register's
address, one OR, one store.`,
    {
      t: 'widget',
      name: 'register-bits',
      props: { challenge: 'set-bit' },
      caption: 'Try setting one bit without changing any other. Type a C expression and watch which bits change.',
    },
    {
      t: 'widget',
      name: 'register-bits',
      props: { challenge: 'clear-bit' },
      caption: 'Now clear one bit. Remember that the mask has to be inverted before the AND.',
    },
    {
      t: 'widget',
      name: 'register-bits',
      props: { challenge: 'toggle' },
      caption: 'Toggle a bit with XOR, so that it flips each time.',
    },
    {
      t: 'check',
      questions: [
        {
          q: '`GPIO_OUT` holds `0x0208` (pins 3 and 9 high). What does it hold after `GPIO_OUT ^= (1u << 3) | (1u << 5);`?',
          kind: 'code',
          choices: [
            {
              t: '`0x0220`',
              ok: true,
              why: 'XOR inverts every bit where the mask has a 1. Pin 3 goes from 1 to 0 and pin 5 from 0 to 1, while pin 9 is outside the mask and keeps its 1.',
            },
            {
              t: '`0x0228`',
              why: 'That is the result of an OR, which can only add 1s. XOR flips a bit that is already 1, so pin 3 cannot stay high.',
            },
            {
              t: '`0x0200`',
              why: 'That would need both masked bits forced to 0, which is what an AND with the inverted mask does. XOR turns a 0 into a 1.',
            },
            {
              t: '`0x0028`',
              why: 'Pin 9 is not in the mask, and XOR with 0 keeps a bit as it was. Only a plain assignment would have wiped it.',
            },
          ],
        },
      ],
    },
    clab({
      title: 'Debug: LEDs that switch each other off',
      prompt: `Three LEDs are on pins 3, 5 and 9. The program configures all three as outputs, turns all three on, then turns LED 5 off. Afterwards pins 3 and 9 should be outputs driving high and pin 5 an output driving low:

\`DIR=0228 OUT=0208\`

Run it, read the register values, and fix the three driver functions.`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

static void led_init(uint32_t pin)
{
    GPIO_DIR = 1u << pin;
}

static void led_on(uint32_t pin)
{
    GPIO_OUT = 1u << pin;
}

static void led_off(uint32_t pin)
{
    GPIO_OUT = ~(1u << pin);
}

int main(void)
{
    led_init(3);
    led_init(5);
    led_init(9);

    led_on(3);
    led_on(5);
    led_on(9);
    led_off(5);
    led_off(5);          /* switching off an LED that is already off must change nothing */

    printf("DIR=%04X OUT=%04X\n", GPIO_DIR & 0xFFFFu, GPIO_OUT & 0xFFFFu);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

static void led_init(uint32_t pin)
{
    GPIO_DIR |= 1u << pin;
}

static void led_on(uint32_t pin)
{
    GPIO_OUT |= 1u << pin;
}

static void led_off(uint32_t pin)
{
    GPIO_OUT &= ~(1u << pin);
}

int main(void)
{
    led_init(3);
    led_init(5);
    led_init(9);

    led_on(3);
    led_on(5);
    led_on(9);
    led_off(5);
    led_off(5);          /* switching off an LED that is already off must change nothing */

    printf("DIR=%04X OUT=%04X\n", GPIO_DIR & 0xFFFFu, GPIO_OUT & 0xFFFFu);
    return 0;
}
`,
      tests: [
        {
          name: 'only the addressed pin changes',
          stdout: 'DIR=0228 OUT=0208\n',
          regs: { GPIO_DIR: 0x228, GPIO_OUT: 0x208 },
        },
      ],
      hints: [
        'Print `GPIO_DIR` after each `led_init` call (or reason it through). How many bits of the register does `=` write, and what value do the bits other than `pin` receive?',
        'After the three `led_init` calls only pin 9 is an output: each call replaced the whole direction register. `led_off` is the worst of the three: `~(1u << 5)` has a 1 in *every* other position, and `=` writes them all.',
        'Use `|=` to set and `&= ~(...)` to clear, in all three functions.',
      ],
      explain: `Plain assignment replaces the register; \`|=\` and \`&= ~\` update one bit of it. The inverted mask is right in \`led_off\`, but it belongs on the right of an AND, where its 1 bits mean "keep". Plain \`=\` is correct only when you intend to define every bit, for example once during initialisation.`,
    }),
    {
      t: 'callout',
      kind: 'safe',
      title: 'Direction registers on a real board',
      md: `On the simulator a wrong \`GPIO_DIR\` write only shows up as a wrong hex value. On a board, a 1 in a direction bit makes
the chip drive that pin. If something else is driving the same wire (another chip's output, or a button that connects
it straight to ground), the two fight, and an ordinary GPIO output keeps driving until something overheats.

Before you make a pin an output, check on the schematic what the pin is wired to. Change direction bits one at a time
with \`|=\` and \`&= ~\`, never with a whole-register \`=\` that also redefines pins you didn't mean to touch. And try new
pin code first on a development board with nothing extra connected.`,
    },
    `## Multi-bit fields

So far each setting has been one bit. Many settings need more than that. On Bench-MCU the ADC channel number occupies
bits 7:4 of \`ADC_CTRL\`, and real chips are full of such **fields**: a pin's function select, a clock divider, a UART
word length.

You describe a field with two numbers. Its **shift** is the position of its lowest bit, and its **mask** has ones
across the field's width, already in place. With those two you can read the field and write it:`,
    code(
      C`
#define ADC_CTRL_CH_SHIFT  4
#define ADC_CTRL_CH_MASK   (0xFu << ADC_CTRL_CH_SHIFT)     /* 0x000000F0 */

/* Read the field: isolate it, then move it down to bit 0. */
uint32_t ch = (ADC_CTRL & ADC_CTRL_CH_MASK) >> ADC_CTRL_CH_SHIFT;

/* Write the field: clear all of its bits, then OR in the new value. */
uint32_t tmp = ADC_CTRL;                               /* read             */
tmp &= ~ADC_CTRL_CH_MASK;                              /* clear the field  */
tmp |= (new_ch << ADC_CTRL_CH_SHIFT) & ADC_CTRL_CH_MASK;   /* insert       */
ADC_CTRL = tmp;                                        /* write once       */
`,
      'pseudo',
      {
        caption:
          "These are the two field idioms: one to read a field, one to write it. You'll find complete, running versions in the labs below.",
        explain: [
          {
            lines: '5',
            md: 'To read, you mask first and then shift. The mask throws away the other fields, and the shift moves what is left down to bit 0, so the result is a small number, 0 to 15.',
          },
          {
            lines: '9',
            md: "Don't skip this step. Without it, ORing channel 2 (`0010`) onto an existing channel 5 (`0101`) would leave `0111`, which is channel 7. You have to clear a field before you write it, because OR can only add 1s.",
          },
          {
            lines: '10',
            md: 'The final `& MASK` is a guard. If someone passes an out-of-range `new_ch` (say 16), it stops the extra bit from spilling into the bits above the field.',
          },
          {
            lines: '11',
            md: 'A single store. The hardware never sees the half-finished value with the field cleared. That matters when a field selects something live, such as a clock source.',
          },
        ],
      },
    ),
    {
      t: 'figure',
      caption:
        'Selecting ADC channel 6 when ADC_CTRL holds 0x90 (channel 9): clear the field, insert the new value, add START, and only then write the register, once.',
      svg: `<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<text x="310" y="22" text-anchor="middle">CH field (bits 7:4)</text>
<text x="530" y="22" text-anchor="middle">START</text>
<path d="M232 32 H388" fill="none" stroke="var(--link)" stroke-width="2"/>
<path d="M512 32 H548" fill="none" stroke="var(--copper)" stroke-width="2"/>
<text x="250" y="56" text-anchor="middle" fill="var(--muted)">7</text>
<text x="290" y="56" text-anchor="middle" fill="var(--muted)">6</text>
<text x="330" y="56" text-anchor="middle" fill="var(--muted)">5</text>
<text x="370" y="56" text-anchor="middle" fill="var(--muted)">4</text>
<text x="410" y="56" text-anchor="middle" fill="var(--muted)">3</text>
<text x="450" y="56" text-anchor="middle" fill="var(--muted)">2</text>
<text x="490" y="56" text-anchor="middle" fill="var(--muted)">1</text>
<text x="530" y="56" text-anchor="middle" fill="var(--muted)">0</text>
<text x="12" y="91">read ADC_CTRL</text>
<rect x="230" y="70" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="250" y="91" text-anchor="middle">1</text>
<rect x="270" y="70" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="290" y="91" text-anchor="middle">0</text>
<rect x="310" y="70" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="330" y="91" text-anchor="middle">0</text>
<rect x="350" y="70" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="370" y="91" text-anchor="middle">1</text>
<rect x="390" y="70" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="410" y="91" text-anchor="middle">0</text>
<rect x="430" y="70" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="450" y="91" text-anchor="middle">0</text>
<rect x="470" y="70" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="490" y="91" text-anchor="middle">0</text>
<rect x="510" y="70" width="40" height="30" fill="var(--surface)" stroke="var(--copper)" stroke-width="2"/>
<text x="530" y="91" text-anchor="middle">0</text>
<text x="584" y="91">0x90</text>
<text x="12" y="137">clear: &amp; ~0xF0</text>
<rect x="230" y="116" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="250" y="137" text-anchor="middle">0</text>
<rect x="270" y="116" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="290" y="137" text-anchor="middle">0</text>
<rect x="310" y="116" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="330" y="137" text-anchor="middle">0</text>
<rect x="350" y="116" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="370" y="137" text-anchor="middle">0</text>
<rect x="390" y="116" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="410" y="137" text-anchor="middle">0</text>
<rect x="430" y="116" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="450" y="137" text-anchor="middle">0</text>
<rect x="470" y="116" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="490" y="137" text-anchor="middle">0</text>
<rect x="510" y="116" width="40" height="30" fill="var(--surface)" stroke="var(--copper)" stroke-width="2"/>
<text x="530" y="137" text-anchor="middle">0</text>
<text x="584" y="137">0x00</text>
<text x="12" y="183">insert: | (6 &lt;&lt; 4)</text>
<rect x="230" y="162" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="250" y="183" text-anchor="middle">0</text>
<rect x="270" y="162" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="290" y="183" text-anchor="middle">1</text>
<rect x="310" y="162" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="330" y="183" text-anchor="middle">1</text>
<rect x="350" y="162" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="370" y="183" text-anchor="middle">0</text>
<rect x="390" y="162" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="410" y="183" text-anchor="middle">0</text>
<rect x="430" y="162" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="450" y="183" text-anchor="middle">0</text>
<rect x="470" y="162" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="490" y="183" text-anchor="middle">0</text>
<rect x="510" y="162" width="40" height="30" fill="var(--surface)" stroke="var(--copper)" stroke-width="2"/>
<text x="530" y="183" text-anchor="middle">0</text>
<text x="584" y="183">0x60</text>
<text x="12" y="229">set START: | 1</text>
<rect x="230" y="208" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="250" y="229" text-anchor="middle">0</text>
<rect x="270" y="208" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="290" y="229" text-anchor="middle">1</text>
<rect x="310" y="208" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="330" y="229" text-anchor="middle">1</text>
<rect x="350" y="208" width="40" height="30" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="370" y="229" text-anchor="middle">0</text>
<rect x="390" y="208" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="410" y="229" text-anchor="middle">0</text>
<rect x="430" y="208" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="450" y="229" text-anchor="middle">0</text>
<rect x="470" y="208" width="40" height="30" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="490" y="229" text-anchor="middle">0</text>
<rect x="510" y="208" width="40" height="30" fill="var(--surface)" stroke="var(--copper)" stroke-width="2"/>
<text x="530" y="229" text-anchor="middle">1</text>
<text x="584" y="229">0x61</text>
<text x="320" y="272" text-anchor="middle">all of this happens in a local; then one store: ADC_CTRL = 0x61</text>
</svg>`,
    },
    {
      t: 'widget',
      name: 'register-bits',
      props: { challenge: 'field-read' },
      caption: 'Extract a multi-bit field so that it comes out as a plain number.',
    },
    {
      t: 'widget',
      name: 'register-bits',
      props: { challenge: 'field-write' },
      caption: 'Replace a field with a new value without disturbing the bits around it.',
    },
    {
      t: 'predict',
      q: 'A control register holds `0x0000_0050` (channel field, bits 7:4, is 5). Code selects channel 2 with `CTRL |= (2u << 4);`. What channel is selected afterwards?',
      choices: [
        {
          t: '7',
          ok: true,
          why: "`0101 | 0010` is `0111`. OR can't turn the existing 1 bits off, so the old and new values end up merged.",
        },
        {
          t: '2',
          why: "You'd only get that if the old field were cleared first. OR alone only ever adds 1 bits to what's already there.",
        },
        {
          t: '5',
          why: 'The OR does change the register: bit 5 of the register (which is value bit 1 of the field) goes from 0 to 1.',
        },
        {
          t: '0',
          why: 'Nothing in this statement clears bits. A field only becomes 0 through an AND with an inverted mask.',
        },
      ],
      reveal:
        'This bug hides during bring-up. After reset the field starts at 0, so the first write appears to work, and you only see the problem when the field is written a second time.',
    },
    clab({
      title: 'Write: select an ADC channel and convert',
      prompt: `Implement \`adc_read(channel)\` for the Bench-MCU ADC (see the register table in \`docs/BENCH_MCU.md\`):

1. Replace the channel field (bits 7:4 of \`ADC_CTRL\`) with \`channel\`, leaving the other bits alone.
2. Set the \`START\` bit (bit 0). It clears itself.
3. Wait until \`DONE\` (bit 0 of \`ADC_STATUS\`) is set.
4. Return \`ADC_DATA\`.

The last line printed shows \`ADC_CTRL\` in hex. After reading channels 3, 10 and 1 it must show channel 1 only.`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

#define ADC_CTRL_START     (1u << 0)
#define ADC_CTRL_CH_SHIFT  4
#define ADC_CTRL_CH_MASK   (0xFu << ADC_CTRL_CH_SHIFT)
#define ADC_STATUS_DONE    (1u << 0)

static uint32_t adc_read(uint32_t channel)
{
    /* TODO: field update, start, wait for DONE, return the result */
    ADC_CTRL |= channel << ADC_CTRL_CH_SHIFT;
    return 0;
}

int main(void)
{
    printf("ch3=%u\n", adc_read(3));
    printf("ch10=%u\n", adc_read(10));
    printf("ch1=%u\n", adc_read(1));
    printf("ctrl=%02X\n", ADC_CTRL);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

#define ADC_CTRL_START     (1u << 0)
#define ADC_CTRL_CH_SHIFT  4
#define ADC_CTRL_CH_MASK   (0xFu << ADC_CTRL_CH_SHIFT)
#define ADC_STATUS_DONE    (1u << 0)

static uint32_t adc_read(uint32_t channel)
{
    uint32_t ctrl = ADC_CTRL;
    ctrl &= ~ADC_CTRL_CH_MASK;
    ctrl |= (channel << ADC_CTRL_CH_SHIFT) & ADC_CTRL_CH_MASK;
    ADC_CTRL = ctrl | ADC_CTRL_START;

    while ((ADC_STATUS & ADC_STATUS_DONE) == 0) {
        /* conversion in progress */
    }
    return ADC_DATA;
}

int main(void)
{
    printf("ch3=%u\n", adc_read(3));
    printf("ch10=%u\n", adc_read(10));
    printf("ch1=%u\n", adc_read(1));
    printf("ctrl=%02X\n", ADC_CTRL);
    return 0;
}
`,
      tests: [
        {
          name: 'three conversions, channel field replaced each time',
          adc: [1000, 4095, 7],
          stdout: 'ch3=1000\nch10=4095\nch1=7\nctrl=10\n',
        },
      ],
      hints: [
        'The starter ORs the channel in. What does the field hold after channels 3, 10 and 1 have each been ORed into it? What has to happen to the old channel before the new one goes in?',
        'Read `ADC_CTRL` into a local, AND it with `~ADC_CTRL_CH_MASK`, OR in `(channel << SHIFT) & MASK`, and write it back together with the START bit.',
        'Poll with `while ((ADC_STATUS & ADC_STATUS_DONE) == 0) { }` before reading `ADC_DATA`.',
      ],
      explain: `Clear-then-insert is the only way to *replace* a field. Building the new value in a local and writing once also lets the channel and the START bit arrive in the same store. The polling loop is the software half of a hardware handshake: the converter needs time, and \`DONE\` is how it says the data register is valid.`,
    }),
    {
      t: 'check',
      questions: [
        {
          q: '`ADC_CTRL` reads `0x000000A1`. What does `(ADC_CTRL & ADC_CTRL_CH_MASK) >> ADC_CTRL_CH_SHIFT` give?',
          kind: 'code',
          choices: [
            {
              t: '10',
              ok: true,
              why: 'The mask keeps bits 7:4, giving `0xA0`, and the shift by 4 moves them down to `0xA`. The START bit in bit 0 is thrown away by the mask.',
            },
            {
              t: '160',
              why: 'That is `0xA0`, the field still sitting at bits 7:4. The shift is the step that turns the isolated bits into a channel number from 0 to 15.',
            },
            {
              t: '1',
              why: 'That is bit 0, the START bit. The channel field lives four bits higher, and the mask discards bit 0.',
            },
            {
              t: '161',
              why: 'That is the whole register read as a number. Without the mask and the shift, the START bit and the channel stay mixed together.',
            },
          ],
        },
      ],
    },
    `## Registers where read-modify-write is wrong

Read-modify-write quietly assumes the register behaves like memory: what you read is what was last written, and writing
the same value back changes nothing. Peripheral registers often break that assumption.

How do you know which ones? The datasheet marks each bit's **access type**, which tells you what reading and writing
that bit does:

| Type | Meaning | Consequence |
|---|---|---|
| RW | read/write | behaves like memory; RMW is fine |
| RO | read-only | writes are ignored |
| WO | write-only | reads return 0 or garbage; RMW is meaningless |
| W1C | write 1 to clear | writing 1 clears the flag, writing 0 does nothing |
| W1S / W1T | write 1 to set / toggle | used in dedicated set, clear and toggle registers |
| RC | clear on read | merely *reading* (even in a debugger's register view) clears the flags |

### Write-1-to-clear status flags

The W1C row is the one that catches people, so let's take it first. Interrupt and status flags are commonly W1C. The
reason is that software can then acknowledge one event with a single write, without a read-modify-write racing against
the hardware setting another flag. Bench-MCU's \`TIM_STATUS\` bit 0 (\`EXPIRED\`) is W1C.

Let's work through a case. Suppose a status register has two W1C flags, \`RX_DONE\` (bit 0) and \`ERROR\` (bit 2), and
both are pending, so it reads \`0x05\`. You've handled the received data and want to acknowledge only \`RX_DONE\`.
Compare three ways of writing that:

- \`STATUS = RX_DONE;\` writes \`0x01\`. Bit 0 is cleared. Bit 2 is written with 0, which does nothing. **Correct.**
- \`STATUS |= RX_DONE;\` reads \`0x05\`, ORs to \`0x05\`, writes \`0x05\`. **Both flags are cleared.** The error is acknowledged without anyone having handled it.
- \`STATUS &= ~RX_DONE;\` reads \`0x05\`, writes \`0x04\`. Bit 0 gets a 0 (no effect) and bit 2 gets a 1 (cleared). It leaves the flag you meant to clear and clears the one you didn't.

You can check this yourself. The model below runs on a PC. It uses a function to stand in for the hardware side of a
W1C register, and replays the three statements:`,
    code(
      C`
#include <stdint.h>
#include <stdio.h>

static uint32_t hw_flags;                              /* what the peripheral holds   */

static uint32_t status_read(void)        { return hw_flags; }
static void     status_write(uint32_t v) { hw_flags &= ~v; }   /* W1C: 1s clear       */

#define RX_DONE (1u << 0)
#define ERROR   (1u << 2)

int main(void)
{
    hw_flags = RX_DONE | ERROR;
    status_write(RX_DONE);                              /* STATUS = RX_DONE;           */
    printf("plain write : %02X\n", (unsigned)hw_flags);

    hw_flags = RX_DONE | ERROR;
    status_write(status_read() | RX_DONE);              /* STATUS |= RX_DONE;          */
    printf("|=          : %02X\n", (unsigned)hw_flags);

    hw_flags = RX_DONE | ERROR;
    status_write(status_read() & ~RX_DONE);             /* STATUS &= ~RX_DONE;         */
    printf("&= ~        : %02X\n", (unsigned)hw_flags);
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'It prints "plain write : 04", "|=          : 00", "&= ~        : 01". The plain write is the only one that clears RX_DONE and leaves the unhandled ERROR flag pending. Keep in mind that this is a software model of the register behaviour, not a hardware measurement.',
      },
    ),
    {
      t: 'callout',
      kind: 'mistake',
      title: '|= on a write-1-to-clear register',
      md: `It looks like "set the bit", and it compiles to a read, an OR and a write. The trouble is in the write: it carries a 1
for **every flag that was pending at the moment of the read**, so all of them are cleared. The symptom you'd see is an
interrupt or error that occasionally goes missing. For W1C registers, write the mask with plain \`=\`.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'An event register `EVT` is clear-on-read (RC): a read returns the pending flags and clears all of them. Events A and B are both pending when this code runs. What happens?',
          kind: 'code',
          code: `if (EVT & EVT_A) { handle_a(); }
if (EVT & EVT_B) { handle_b(); }`,
          lang: 'c',
          choices: [
            {
              t: 'Event B is lost, because the first read already cleared its flag',
              ok: true,
              why: 'Each `EVT` in the source is a separate read. The first one returns both flags and clears them, so the second read sees 0 for B. Read the register once into a local and test the local twice.',
            },
            {
              t: 'Both handlers run, because each test reads the flags it needs',
              why: 'That holds for a register that behaves like memory. On an RC register the read itself changes the register, so whatever the first read returned is gone for the next one.',
            },
            {
              t: 'Event A is lost, because the second read clears it before `handle_a` runs',
              why: 'The reads happen in source order, and `handle_a` runs between them. A has already been seen by the time of the second read.',
            },
            {
              t: 'Nothing goes wrong as long as `EVT` is declared `volatile`',
              why: '`volatile` makes the compiler perform both reads, and the second read is the one that finds the flags already cleared. The qualifier cannot make a read harmless.',
            },
          ],
        },
      ],
    },
    `### Set, clear and toggle registers

RMW has a second weakness, and this one applies even to ordinary RW registers: it takes several instructions. Suppose
an interrupt handler changes the same register between your read and your write. Your write then puts the stale value
back, and the handler's change is lost (the interrupt lesson works through this).

Many GPIO blocks therefore provide write-only companion registers. Bench-MCU has \`GPIO_SET\`, \`GPIO_CLR\` and
\`GPIO_TOGGLE\`. Real parts have equivalents such as \`BSRR\`, \`OUTSET\`/\`OUTCLR\` or \`W1TS\`/\`W1TC\` (the names are
vendor-specific: check the GPIO chapter of your chip's reference manual).

Here's how they help. \`GPIO_SET = 1u << 5;\` is a single store. Bits written as 0 are ignored, so there's nothing to
read first and nothing to lose. Look closely at the operator: it's **plain \`=\`, not \`|=\`**. A write-only register
has no meaningful value to OR with.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'RMW or set/clear registers?',
      md: `- If the peripheral offers set/clear/toggle registers, **use them for pins and flags that an interrupt handler also touches**. One store can't be interrupted half-way.
- For multi-bit fields there's usually no such register. Use RMW, and if an ISR (interrupt service routine, another name for an interrupt handler) writes the same register, protect the sequence with a critical section.
- For configuration you do once at start-up, before interrupts are enabled, either is fine. Choose whichever reads most clearly.`,
    },
    clab({
      title: 'Debug: the flag that will not clear',
      prompt: `The program should toggle the LED on pin 0 once per timer period for three periods, then stop the timer and leave \`EXPIRED\` cleared. \`TIM_STATUS\` bit 0 is **write-1-to-clear**.

It prints \`periods=3\` almost immediately and reports \`flag=1\`: the loop is counting the same expiry three times. Fix the acknowledgement so the output is:

\`periods=3\`
\`waited for each one: yes\`
\`flag=0\`

(\`polls\` counts passes of the wait loop. Three real 200-tick periods need far more than 100 of them.)`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

#define TIM_CTRL_ENABLE      (1u << 0)
#define TIM_CTRL_AUTO_RELOAD (1u << 1)
#define TIM_STATUS_EXPIRED   (1u << 0)

int main(void)
{
    GPIO_DIR |= 1u << 0;

    TIM_LOAD = 200;
    TIM_CTRL = TIM_CTRL_ENABLE | TIM_CTRL_AUTO_RELOAD;

    uint32_t periods = 0;
    uint32_t polls = 0;                            /* how often the loop looked at the flag */
    while (periods < 3) {
        polls++;
        if (TIM_STATUS & TIM_STATUS_EXPIRED) {
            TIM_STATUS &= ~TIM_STATUS_EXPIRED;     /* acknowledge */
            GPIO_TOGGLE = 1u << 0;
            periods++;
        }
    }

    TIM_CTRL = 0;
    printf("periods=%u\n", periods);
    printf("waited for each one: %s\n", polls > 100 ? "yes" : "no");
    printf("flag=%u\n", TIM_STATUS & TIM_STATUS_EXPIRED);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

#define TIM_CTRL_ENABLE      (1u << 0)
#define TIM_CTRL_AUTO_RELOAD (1u << 1)
#define TIM_STATUS_EXPIRED   (1u << 0)

int main(void)
{
    GPIO_DIR |= 1u << 0;

    TIM_LOAD = 200;
    TIM_CTRL = TIM_CTRL_ENABLE | TIM_CTRL_AUTO_RELOAD;

    uint32_t periods = 0;
    uint32_t polls = 0;                            /* how often the loop looked at the flag */
    while (periods < 3) {
        polls++;
        if (TIM_STATUS & TIM_STATUS_EXPIRED) {
            TIM_STATUS = TIM_STATUS_EXPIRED;       /* write 1 to clear */
            GPIO_TOGGLE = 1u << 0;
            periods++;
        }
    }

    TIM_CTRL = 0;
    printf("periods=%u\n", periods);
    printf("waited for each one: %s\n", polls > 100 ? "yes" : "no");
    printf("flag=%u\n", TIM_STATUS & TIM_STATUS_EXPIRED);
    return 0;
}
`,
      tests: [
        {
          name: 'three real periods, flag acknowledged',
          stdout: 'periods=3\nwaited for each one: yes\nflag=0\n',
          regs: { GPIO_OUT: 0x1, TIM_STATUS: 0x0 },
        },
      ],
      hints: [
        'Expand the acknowledgement into its three steps: what is read, what is computed, what is written? Then look up in the access-type table what the register does with that written value.',
        '`&= ~` reads 1, computes 0 and writes 0. Writing 0 to a W1C bit does nothing. The flag is cleared by writing a **1** to it, inside the loop, each time an expiry is handled.',
        '`TIM_STATUS = TIM_STATUS_EXPIRED;` is a plain write of the mask. No read is needed.',
      ],
      explain: `\`&= ~\` reads 1, computes 0 and writes 0, which a W1C bit ignores. The flag stayed set, so the next two loop passes saw the same expiry. With only one flag in this register, \`|=\` would have happened to work; on a register with several flags it clears all pending ones. The habit that is always right for W1C: plain assignment of exactly the bits you have handled.`,
    }),
    clab({
      title: 'Modify: add toggle and masked write to a pin driver',
      prompt: `\`pin_set\` and \`pin_clear\` work and use the atomic set/clear registers. Extend the driver:

- \`pin_toggle(pin)\` inverts one output pin.
- \`pins_write(mask, value)\` makes every pin whose bit is 1 in \`mask\` equal to the corresponding bit of \`value\`, and leaves all other pins unchanged. (Used to drive a 4-bit bus on some of the pins of a port.)

Do not change \`main\`.`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

static void pin_set(uint32_t pin)   { GPIO_SET = 1u << pin; }
static void pin_clear(uint32_t pin) { GPIO_CLR = 1u << pin; }

static void pin_toggle(uint32_t pin)
{
    /* TODO */
}

static void pins_write(uint32_t mask, uint32_t value)
{
    /* TODO */
}

int main(void)
{
    GPIO_DIR = 0xFFu;

    pin_set(0);
    pin_set(7);
    pin_set(6);
    pin_clear(6);
    printf("%02X\n", GPIO_OUT);

    pins_write(0x3Cu, 0x28u);
    printf("%02X\n", GPIO_OUT);

    pins_write(0x0Fu, 0xF6u);
    printf("%02X\n", GPIO_OUT);

    pin_toggle(7);
    pin_toggle(4);
    printf("%02X\n", GPIO_OUT);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

static void pin_set(uint32_t pin)   { GPIO_SET = 1u << pin; }
static void pin_clear(uint32_t pin) { GPIO_CLR = 1u << pin; }

static void pin_toggle(uint32_t pin)
{
    GPIO_TOGGLE = 1u << pin;
}

static void pins_write(uint32_t mask, uint32_t value)
{
    GPIO_OUT = (GPIO_OUT & ~mask) | (value & mask);
}

int main(void)
{
    GPIO_DIR = 0xFFu;

    pin_set(0);
    pin_set(7);
    pin_set(6);
    pin_clear(6);
    printf("%02X\n", GPIO_OUT);

    pins_write(0x3Cu, 0x28u);
    printf("%02X\n", GPIO_OUT);

    pins_write(0x0Fu, 0xF6u);
    printf("%02X\n", GPIO_OUT);

    pin_toggle(7);
    pin_toggle(4);
    printf("%02X\n", GPIO_OUT);
    return 0;
}
`,
      tests: [{ name: 'toggle and masked write', stdout: '81\nA9\nA6\n36\n', regs: { GPIO_OUT: 0x36 } }],
      hints: [
        'Look at the register table: which register inverts output bits when written? For `pins_write`, split the problem in two: which bits of the old `GPIO_OUT` must survive, and which bits of `value` may be used?',
        '`pin_toggle` is one store to `GPIO_TOGGLE`, in the same style as the two functions above it. For `pins_write`, keep the unmasked bits (`GPIO_OUT & ~mask`) and take the masked bits from `value` (`value & mask`).',
        'The third call passes `value = 0xF6` with `mask = 0x0F`. If the high nibble changes, you forgot `& mask` on the value.',
      ],
      explain: `\`(old & ~mask) | (value & mask)\` is the general "replace these bits" expression; a field update is the same thing with a shift. An alternative with no read is two stores: \`GPIO_CLR = mask & ~value; GPIO_SET = mask & value;\`. That version cannot lose an interrupt handler's change to another pin, but the pins pass through an intermediate state between the two writes. Which matters more depends on what is wired to the pins.`,
    }),
    fieldLab,
    `## Three ways to name a register

Everything so far has used names like \`GPIO_OUT\` without asking where they come from. The same store instruction can
be written in C three ways. Vendor code uses all of them, so you need to be able to read each.

**1. Macros that dereference a cast address**, as in the Bench-MCU header. This is the plainest form, and the address is
visible. The drawback is that field helpers written as macros have the argument-evaluation hazards from the first
lesson.

**2. \`static inline\` functions** wrapping the access. They're type-checked, they evaluate their arguments once, you can
step through them in a debugger, and they compile to the same instructions at any optimisation level above \`-O0\`.

**3. A struct laid over the peripheral**, which is the style of Arm's CMSIS device headers. One struct type describes the
register block, and a macro casts the block's base address to a pointer to it, so an access reads
\`UART0->CTRL |= 1u;\`. The struct lesson builds one and covers the cautions.

Here are all three side by side:`,
    code(
      C`
#include <stdint.h>

/* 1. macro */
#define TIM_STATUS_REG  (*(volatile uint32_t *)0x4000200Cu)

/* 2. inline functions */
static inline uint32_t reg_read(const volatile uint32_t *reg)
{
    return *reg;
}

static inline void reg_write_field(volatile uint32_t *reg, uint32_t mask,
                                   unsigned shift, uint32_t value)
{
    *reg = (*reg & ~mask) | ((value << shift) & mask);
}

/* 3. struct overlay */
typedef struct {
    volatile uint32_t CTRL;      /* offset 0x00 */
    volatile uint32_t LOAD;      /* offset 0x04 */
    volatile uint32_t COUNT;     /* offset 0x08 */
    volatile uint32_t STATUS;    /* offset 0x0C */
} timer_regs_t;

#define TIMER0 ((timer_regs_t *)0x40002000u)

void timer_ack(void)
{
    TIMER0->STATUS = 1u;                         /* same store as TIM_STATUS_REG = 1u */
    reg_write_field(&TIMER0->CTRL, 0x3u, 0, 0x3u);
    (void)reg_read(&TIMER0->COUNT);
}
`,
      'reviewed',
      {
        caption:
          "This was written against docs/BENCH_MCU.md, so the addresses are Bench-MCU's and mean nothing on a real chip. It was checked for compile errors with gcc -Wall -Wextra -std=c11 -c, and it was not run.",
      },
    ),
    {
      t: 'exercise',
      prompt:
        'A clock-control register `CLKCTRL` has a 3-bit divider field at bits 10:8. Write a single C statement (or two) that sets the divider to 5 without changing any other bit. Then give the hex value of the register afterwards if it previously held `0x0000_0713`.',
      hints: [
        'Start with the mask. You need three 1 bits at position 8: `0x7u << 8` = `0x700`.',
        'Now the two halves of the update: clear with `& ~0x700`, then insert with `| (5u << 8)`.',
        'For the old value `0x713`, the field (the hex digit at bits 11:8, lower three bits) is 7. Replace it with 5 and keep `0x13`.',
      ],
      solution:
        "`CLKCTRL = (CLKCTRL & ~(0x7u << 8)) | (5u << 8);` The AND clears the old field value 7 and the OR inserts 5, which gives `0x0000_0513`. If you'd used `|=` alone, the field would still hold 7 (`111 | 101 = 111`).",
      answer: {
        type: 'text',
        accept: ['(0x)?[0_ ]*513h?'],
        nudge: 'Give the final register value in hex. Only bits 10:8 change; bits 7:0 keep `0x13`.',
      },
    },
    `## A harder case: reading a datasheet register description

When you meet a chip you haven't used before, ask four questions before every register write, and answer them from
the register description in the reference manual:

1. **What is the reset value?** Fields you don't write keep it.
2. **What is each bit's access type?** RW, W1C, RC and "reserved" each need different handling. Reserved bits should be written with their reset value or preserved by RMW, as the manual instructs.
3. **Does a write have side effects?** Writing a data register starts a transmission. Reading one pops a FIFO (a first-in, first-out queue of bytes), which means the read removes the byte it returns.
4. **Is there an ordering rule?** Some fields may only change while the peripheral is disabled, and some registers need an unlock key written first.

Let's apply this to Bench-MCU's \`UART_DATA\`. It's RW, but a read *pops the receive buffer*. So reading it twice "to
be sure" discards a byte, and a debugger's live register view can do the same. Some registers don't behave like
memory, and the manual is where you find out which.`,
    {
      t: 'worked',
      title: 'Reading a status register at a breakpoint',
      problem: `Your program is halted at a breakpoint, and the debugger's peripheral view shows Bench-MCU's \`UART_STATUS\` as
\`0x00000005\`. The register table in \`docs/BENCH_MCU.md\` lists it as RO, with bit 0 \`TX_READY\`, bit 1 \`RX_AVAIL\` and
bit 2 \`RX_OVERRUN\`. Work out what the UART is telling you, and what you can look at next without disturbing it.`,
      steps: [
        {
          ask: 'Which bits are set in 0x5?',
          md: '`0x5` is `101` in binary, so bits 0 and 2 are 1 and bit 1 is 0. Bits 31 to 3 are all 0.',
        },
        {
          ask: 'What does each of those bits say about the UART?',
          md: '`TX_READY` = 1: the transmitter can take another byte. `RX_AVAIL` = 0: no received byte is waiting. `RX_OVERRUN` = 1: by the usual meaning of an overrun flag, a byte arrived when there was no room for it, so at least one received byte has been lost. The manual says exactly what sets this flag and what clears it, and you need both answers before you touch it.',
        },
        {
          ask: 'Which of the UART registers is safe to show in a live view?',
          md: '`UART_STATUS` is read-only and the table lists no side effect for reading it, so watching it changes nothing. `UART_DATA` is different: a read pops the next received byte. Leave it out of the live view, or every refresh is one more read the firmware never sees.',
        },
        {
          ask: 'Before you blame the receive code for the overrun, what else could have caused it?',
          md: 'The breakpoint itself. While the CPU is halted, nothing reads the UART, but the sender keeps sending. Check whether bytes were arriving while you were stopped. If they were, the overrun tells you about your debugging session and says nothing yet about the firmware.',
        },
      ],
      takeaway:
        'Decode a register value bit by bit against the table, then ask the same two questions of every register you plan to look at: does reading it change anything, and could your own debugging have caused what you see?',
    },
    {
      t: 'worked',
      title: 'Changing a divisor that may only change while the UART is off',
      problem: `UART0 on Bench-MCU is running with \`UART_CTRL\` = \`0x3\` (\`ENABLE\` in bit 0, \`RX_IRQ_EN\` in bit 1) and
\`UART_BAUD\` = 104. You need the divisor to be 52. Suppose the manual gives this ordering rule (question 4 above): the
divisor may only change while the UART is disabled. Bench-MCU itself only stores the divisor, so treat this as practice
for a chip that does enforce such a rule. Plan the writes so that no byte is cut short and \`RX_IRQ_EN\` survives.`,
      steps: [
        {
          ask: 'What has to finish before you disable the UART?',
          md: 'The byte written last may still be on its way out. Poll until `TX_READY` (bit 0 of `UART_STATUS`) reads 1, as `uart0_putc` does. On a real chip, check the manual for which flag means the last bit has actually left the pin.',
        },
        {
          ask: 'Which statement disables the UART and keeps RX_IRQ_EN?',
          md: '`UART_CTRL &= ~UART_CTRL_ENABLE;` reads `0x3`, ANDs with `~0x1` and writes `0x2`. A plain `UART_CTRL = 0;` would also stop the UART, but it writes `0x0` and silently switches off the receive interrupt as well.',
        },
        {
          ask: 'How do you write the new divisor?',
          md: '`UART_BAUD = 52;`. Here a plain assignment is right, because the whole register is the divisor and you mean to define all of it.',
        },
        {
          ask: 'How do you turn the UART back on, and what should you read back?',
          md: '`UART_CTRL |= UART_CTRL_ENABLE;` reads `0x2` and writes `0x3`. Read both registers back: `UART_BAUD` should be 52 and `UART_CTRL` should be `0x3`, the value you started with.',
        },
      ],
      takeaway:
        'Disable, change, re-enable, with each step a read-modify-write that touches only its own bit, and finish by reading back. The same order applies to any field the manual says may only change while a peripheral is stopped.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Your first writes to an unfamiliar register',
      md: `On real hardware a register write can do more than change a number. A pin-function register can hand the debug pins
over to GPIO and cut off your probe (the debugging section shows the way back in, connect under reset, which needs the
reset line wired to the probe). A clock or power register can stop the very peripheral you are watching.

So before the first write, read the register straight after a reset, before your code has touched it, and compare it
with the reset value in the manual. If they differ, your
address or overlay is wrong, and you've found out without changing anything. Then change one field at a time and read
it back, on a development board whose recovery path you have already tried. Keep live views closed on registers that
change state when they're read.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'Arm CMSIS-Core: peripheral access conventions',
          url: 'https://arm-software.github.io/CMSIS_6/latest/Core/group__peripheral__gr.html',
          note: 'struct-per-peripheral layout and the __IO/__I/__O access qualifiers',
        },
        {
          title: 'CMSIS-SVD: register and field access types',
          url: 'https://arm-software.github.io/CMSIS_5/SVD/html/elem_registers.html',
          note: 'defines read-write, writeOnly, oneToClear and similar terms',
        },
        {
          title: 'C11 draft N1570 §6.5.16.2 (compound assignment)',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Which statement clears bit 4 of `CTRL` and leaves every other bit unchanged?',
      kind: 'code',
      choices: [
        {
          t: '`CTRL &= ~(1u << 4);`',
          ok: true,
          why: 'The inverted mask has a single 0 at bit 4. The AND forces that bit to 0 and keeps every other bit as it was.',
        },
        {
          t: '`CTRL = CTRL & (1u << 4);`',
          why: "Without the inversion, the mask has a 1 only at bit 4. So the AND keeps bit 4 and clears the other 31 bits, which is the reverse of what you're after.",
        },
        {
          t: '`CTRL = ~(1u << 4);`',
          why: 'This is a plain assignment, so it writes all 32 bits. Every bit other than bit 4 gets a 1, whatever it held before.',
        },
        {
          t: '`CTRL ^= (1u << 4);`',
          why: 'XOR inverts the bit. That only clears it if it happened to be set. If it was already 0, this sets it.',
        },
      ],
    },
    {
      q: 'A W1C interrupt status register reads `0x0A` (flags 1 and 3 pending). The handler has dealt with flag 1 only. Which acknowledgement is correct?',
      kind: 'code',
      choices: [
        {
          t: '`STATUS = (1u << 1);`',
          ok: true,
          why: 'Only flag 1 gets a 1 written to it. Flag 3 gets a 0, which has no effect on a W1C bit, so it stays pending for later.',
        },
        {
          t: '`STATUS |= (1u << 1);`',
          why: 'Expand it into read, OR, write. The value read back already contains flag 3, so the write carries a 1 for that flag too, and you acknowledge an event nobody handled.',
        },
        {
          t: '`STATUS &= ~(1u << 1);`',
          why: 'Follow the bits. This writes 0 to the flag you want gone (no effect) and 1 to the other pending flag (cleared). That is the wrong way round on both counts.',
        },
        {
          t: '`STATUS = 0;`',
          why: 'Writing 0 to a write-1-to-clear bit does nothing at all. The flag you handled would still be set, so the interrupt would fire again immediately.',
        },
      ],
    },
    {
      q: 'Why do GPIO blocks provide separate SET and CLR registers when `OUT |= mask` already works?',
      kind: 'arch',
      choices: [
        {
          t: 'A single store cannot be split by an interrupt, so concurrent changes to other pins are not lost',
          ok: true,
          why: "Read-modify-write is several instructions. If a handler changes another bit in between, your write puts the stale value back and the handler's change is overwritten.",
        },
        {
          t: 'A write to SET or CLR completes faster on the bus than a write to OUT',
          why: 'Each of these is one bus write and takes the same time. The store itself is no quicker to SET or CLR than to OUT.',
        },
        {
          t: 'OUT is read-only on most microcontrollers, so it cannot be used to drive pins',
          why: 'The output data register is normally read/write, and you can drive pins through it. The extra registers exist in addition to it.',
        },
        {
          t: 'They let you change pins on several ports at once with one instruction, which OUT cannot do',
          why: 'Each set/clear register belongs to one port, the same as the output register it controls. Neither reaches across ports.',
        },
      ],
    },
    {
      q: 'A 2-bit field at bits 5:4 currently holds 3. What does `REG |= (1u << 4);` leave in the field?',
      kind: 'code',
      choices: [
        {
          t: '3',
          ok: true,
          why: 'OR can only add 1 bits. The field was `11`, so ORing `01` onto it changes nothing.',
        },
        {
          t: '1',
          why: "That would be the result if the field had been replaced. Replacing it needs both of its bits cleared first with an AND, and this statement doesn't do that.",
        },
        { t: '0', why: "OR never turns a bit off, so a field that isn't zero can't become 0 this way." },
        {
          t: '4',
          why: "A 2-bit field can only hold 0 to 3. The 4 in the statement is the bit position used to build the mask. It isn't something the field can contain.",
        },
      ],
    },
    {
      q: 'In a field-update helper, why is the new value written as `(value << SHIFT) & MASK` rather than just `value << SHIFT`?',
      kind: 'security',
      choices: [
        {
          t: 'So that a value too large for the field cannot alter the neighbouring bits',
          ok: true,
          why: "Without the mask, an argument that's out of range silently alters the configuration bits next to the field, and those may control something unrelated.",
        },
        {
          t: 'To clear the old contents of the field before the new value is ORed into the register',
          why: "Clearing the old contents is a separate step: the `& ~MASK` applied to the register value. Masking the new value doesn't touch what the register already holds.",
        },
        {
          t: 'Because a shift is undefined unless it is followed by an AND with a mask',
          why: 'A shift by a valid count is fully defined on its own. Nothing in C requires an AND after it.',
        },
        {
          t: 'It makes the write to the register atomic with respect to interrupts',
          why: 'Masking is arithmetic done in a CPU register. It has no influence on whether an interrupt can come between the read and the write.',
        },
      ],
    },
    {
      q: "A debugger's peripheral view is open on a UART whose data register pops the receive FIFO when read. What might you observe?",
      kind: 'arch',
      choices: [
        {
          t: "Received bytes go missing from the firmware's point of view",
          ok: true,
          why: "The debugger's reads have the same side effect as the firmware's. Each one removes a byte, so the firmware never gets to see it.",
        },
        {
          t: 'Nothing; a debugger reads registers through a path without side effects',
          why: "A debugger reads memory-mapped registers through the same bus as the CPU. The peripheral can't tell who is asking, so it reacts the same way.",
        },
        {
          t: 'The UART transmits an extra byte each time the view refreshes',
          why: 'Transmission is triggered by writes to the data register. The view only reads, so it never starts one.',
        },
        {
          t: 'The baud rate changes because the divisor register is rewritten',
          why: "Reading registers doesn't modify the divisor. The side effect in this question is confined to the receive FIFO.",
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ lesson 6 */
const structs: Lesson = {
  id: 'ec-structs-unions-enums',
  title: 'Structs, unions and enums',
  minutes: 85,
  summary:
    "You'll see how aggregate types are laid out in memory, how a struct is placed over a peripheral, how a table of structs can hold functions to call, and where reinterpreting bytes through a union stops being portable.",
  skills: ['ec-struct-layout', 'ec-struct-overlay', 'ec-byte-order'],
  blocks: [
    `## Why the layout of aggregate types matters

Structs, unions and enums are C's ways of building a type out of other types. Firmware uses them for register blocks,
protocol messages, log records and state machines.

In all of these the exact bytes matter, because the data is read by hardware or by another system. That makes the way
the compiler lays the type out in memory part of your design, and you can't leave it as a detail for the compiler.

The layout is often different from what the field list suggests. Take a sensor record with a 1-byte tag, a 4-byte
value and a 2-byte CRC. That's 7 bytes of data, but \`sizeof\` reports 12. And if you send that struct over a radio
link as it lies in memory, a receiver written for a different MCU can decode garbage. Both facts follow from how the
compiler lays out a \`struct\`, so that's where we'll start.

## Structs: fields at fixed offsets

A \`struct\` groups named fields into one object. The fields are stored **in declaration order**, each at a fixed
**offset** from the start, meaning a fixed number of bytes in.

That's all field access is. \`s.value\` compiles to "address of \`s\` plus the offset of \`value\`". And \`p->value\`
is \`(*p).value\`, the same access through a pointer.

So where do the extra 5 bytes in the sensor record come from? The compiler may insert unused **padding** bytes between
fields, and after the last one, so that every field sits at an address its type requires (the alignment lesson
explains why). It never reorders fields. Here's the record, with the offsets printed:`,
    code(
      C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

typedef struct {
    uint8_t  tag;      /* 1 byte                     */
    uint32_t value;    /* 4 bytes, must start at a multiple of 4 */
    uint16_t crc;      /* 2 bytes                    */
} record_t;

int main(void)
{
    printf("sizeof=%zu\n", sizeof(record_t));
    printf("tag@%zu value@%zu crc@%zu\n",
           offsetof(record_t, tag), offsetof(record_t, value), offsetof(record_t, crc));

    record_t r = { .tag = 7, .value = 1000, .crc = 0xBEEF };
    record_t *p = &r;
    p->value += 1;
    printf("%d %u %04X\n", r.tag, (unsigned)r.value, r.crc);
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'It prints "sizeof=12", "tag@0 value@4 crc@8", "7 1001 BEEF". These particular numbers are the same on x86-64 and on 32-bit Arm and RISC-V.',
        explain: [
          {
            lines: '5-9',
            md: "Let's walk the layout. `tag` sits at offset 0. Then come three padding bytes, so that `value` can start at 4 and occupy 4 to 7. `crc` is at 8 to 9. Finally there are two trailing padding bytes, so that the total size is a multiple of the strictest alignment (4).",
          },
          {
            lines: '17',
            md: "These are designated initialisers: each one names the field it sets. Any field you don't name is set to zero.",
          },
          {
            lines: '19',
            md: '`p->value` loads the pointer, adds offset 4, and does a 32-bit load and store at that address.',
          },
        ],
      },
    ),
    {
      t: 'widget',
      name: 'struct-layout',
      props: { source: 'struct record {\n  uint8_t  tag;\n  uint32_t value;\n  uint16_t crc;\n};' },
      caption: 'This is the record from the example. Find the padding, then reorder the fields to make it smaller.',
    },
    {
      t: 'worked',
      title: 'Shrinking a log record that is kept 64 times in RAM',
      problem: `A data logger keeps the last 64 entries of this record in a static array, on a 32-bit MCU that aligns 4-byte types
to 4 and 2-byte types to 2. How big is one record, how much smaller can reordering make it, and how do you stop a later
edit from quietly undoing the saving?`,
      code: `typedef struct {
    uint8_t  flags;
    uint32_t timestamp;
    uint8_t  id;
    uint32_t value;
    uint16_t crc;
} log_entry_t;`,
      lang: 'c',
      steps: [
        {
          ask: 'Where does each field land, and what is sizeof?',
          md: '`flags` at 0, then 3 padding bytes so `timestamp` can start at 4 (4 to 7). `id` at 8, then 3 more padding bytes so `value` can start at 12 (12 to 15). `crc` at 16 to 17. That is 18 bytes, rounded up to the next multiple of 4: `sizeof` is 20, and 8 of those bytes are padding.',
        },
        {
          ask: 'Which order removes the padding?',
          md: 'Put the widest fields first: `timestamp` at 0, `value` at 4, `crc` at 8 to 9, `flags` at 10, `id` at 11. That is 12 bytes, already a multiple of 4, so there is no trailing padding either. `sizeof` is 12.',
        },
        {
          ask: 'What does that save across the whole array?',
          md: '64 × 20 = 1 280 bytes before, 64 × 12 = 768 bytes after, so the reorder gives back 512 bytes of RAM, which would be a quarter of the RAM on an MCU with 2 KiB.',
        },
        {
          ask: 'How do you make the build fail if someone adds a field in the wrong place later?',
          md: 'Add `_Static_assert(sizeof(log_entry_t) == 12, "log_entry_t grew");` next to the type. The size is checked on every build, at no cost at run time. If the record is also written to flash or sent to another system, assert the offsets with `offsetof` too, because a reorder changes them.',
        },
      ],
      takeaway:
        'Order fields from widest to narrowest and check the result with `sizeof` and `_Static_assert`. Reordering is free for data that stays inside one program, and a format change for data that leaves it.',
    },
    `## On hardware: a struct laid over a peripheral

Fixed offsets from a start address should sound familiar, because that's also how a peripheral is described. Its
registers sit at consecutive offsets from a base address. On Bench-MCU the UART has \`DATA\` at +0, \`STATUS\` at +4,
\`CTRL\` at +8 and \`BAUD\` at +12.

A struct of four \`uint32_t\` fields has exactly those offsets. So if you cast the base address to a pointer to that
struct, you get named access to every register:`,
    code(
      C`
typedef struct {
    volatile uint32_t DATA;      /* 0x00 */
    volatile uint32_t STATUS;    /* 0x04 */
    volatile uint32_t CTRL;      /* 0x08 */
    volatile uint32_t BAUD;      /* 0x0C */
} uart_regs_t;

#define UART0 ((uart_regs_t *)0x40001000u)

/* UART0->CTRL |= 1u;   compiles to: load from 0x40001008, OR, store to 0x40001008 */
`,
      'interp',
      {
        caption:
          "These are Bench-MCU addresses, which are fictional. You'll complete and run this code in the lab below.",
      },
    ),
    `A struct used this way is often called a register **overlay**, because it's laid over memory that already exists
and reserves no storage of its own. This is the style of Arm's CMSIS device headers, and vendors generate such headers
from a machine-readable description of the chip.

It also buys you something practical. A second UART is the same struct type at a different base address, so one driver
can serve both by taking a \`uart_regs_t *\` parameter.`,
    {
      t: 'figure',
      caption:
        'The uart_regs_t overlay laid over Bench-MCU UART0: each field offset plus the base address 0x40001000 gives the address of one register.',
      svg: `<svg viewBox="0 0 660 264" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<text x="130" y="24" text-anchor="middle">uart_regs_t: field offsets</text>
<text x="510" y="24" text-anchor="middle">UART0: register addresses</text>
<rect x="20" y="40" width="220" height="36" fill="var(--surface)" stroke="currentColor"/>
<text x="34" y="63">DATA</text>
<text x="226" y="63" text-anchor="end" fill="var(--muted)">+0x00</text>
<rect x="380" y="40" width="260" height="36" fill="var(--surface)" stroke="var(--copper)"/>
<text x="394" y="63">0x40001000</text>
<text x="626" y="63" text-anchor="end" fill="var(--muted)">UART_DATA</text>
<path d="M244 58 H370" fill="none" stroke="var(--link)" stroke-width="2"/>
<path d="M378 58 l-10 -5 v10 z" fill="var(--link)"/>
<rect x="20" y="88" width="220" height="36" fill="var(--surface)" stroke="currentColor"/>
<text x="34" y="111">STATUS</text>
<text x="226" y="111" text-anchor="end" fill="var(--muted)">+0x04</text>
<rect x="380" y="88" width="260" height="36" fill="var(--surface)" stroke="var(--copper)"/>
<text x="394" y="111">0x40001004</text>
<text x="626" y="111" text-anchor="end" fill="var(--muted)">UART_STATUS</text>
<path d="M244 106 H370" fill="none" stroke="var(--link)" stroke-width="2"/>
<path d="M378 106 l-10 -5 v10 z" fill="var(--link)"/>
<rect x="20" y="136" width="220" height="36" fill="var(--surface)" stroke="currentColor"/>
<text x="34" y="159">CTRL</text>
<text x="226" y="159" text-anchor="end" fill="var(--muted)">+0x08</text>
<rect x="380" y="136" width="260" height="36" fill="var(--surface)" stroke="var(--copper)"/>
<text x="394" y="159">0x40001008</text>
<text x="626" y="159" text-anchor="end" fill="var(--muted)">UART_CTRL</text>
<path d="M244 154 H370" fill="none" stroke="var(--link)" stroke-width="2"/>
<path d="M378 154 l-10 -5 v10 z" fill="var(--link)"/>
<rect x="20" y="184" width="220" height="36" fill="var(--surface)" stroke="currentColor"/>
<text x="34" y="207">BAUD</text>
<text x="226" y="207" text-anchor="end" fill="var(--muted)">+0x0C</text>
<rect x="380" y="184" width="260" height="36" fill="var(--surface)" stroke="var(--copper)"/>
<text x="394" y="207">0x4000100C</text>
<text x="626" y="207" text-anchor="end" fill="var(--muted)">UART_BAUD</text>
<path d="M244 202 H370" fill="none" stroke="var(--link)" stroke-width="2"/>
<path d="M378 202 l-10 -5 v10 z" fill="var(--link)"/>
<text x="330" y="250" text-anchor="middle">UART0-&gt;CTRL is base 0x40001000 + offset 0x08 = 0x40001008</text>
</svg>`,
    },
    {
      t: 'callout',
      kind: 'warn',
      title: 'Cautions for register overlays',
      md: `- **Every field must be the register's exact width**, and the struct must have no unintended padding. Where the register map has gaps, you need explicit \`uint32_t reserved[n];\` fields to fill them. Verify offsets with \`_Static_assert(offsetof(uart_regs_t, CTRL) == 0x08, "…");\`.
- **Every field must be \`volatile\`.** Otherwise the optimiser may drop or merge accesses (that's the next lesson).
- **Do not use bit-fields for register bits** in portable code, for two reasons. The order in which a compiler allocates bit-fields within a word is implementation-defined. And a bit-field write is a hidden read-modify-write of the whole register, which is wrong for W1C and write-only bits.
- **Prefer the vendor's header** over writing your own. It was generated from the same data as the reference manual.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A hand-written overlay declares `STATUS` as `volatile uint16_t` by mistake; the other three fields stay `volatile uint32_t`. What is `offsetof(uart_regs_t, CTRL)` now?',
          kind: 'code',
          choices: [
            {
              t: '0x08',
              ok: true,
              why: '`STATUS` ends at offset 6, and the compiler inserts 2 padding bytes so the 4-byte `CTRL` can start at a multiple of 4. The offset survives, which is why this mistake is easy to miss: what breaks is the width of every `STATUS` access.',
            },
            {
              t: '0x06',
              why: '`CTRL` is a 4-byte field, and the compiler will not start it at an address that is not a multiple of 4. Something has to fill the 2 bytes after `STATUS`.',
            },
            {
              t: '0x0A',
              why: 'That adds 4 bytes of padding instead of 2. The compiler adds only as much as it needs to reach the next multiple of 4.',
            },
            {
              t: '0x04',
              why: '`STATUS` still sits at offset 4 and takes up 2 bytes there. `CTRL` has to come after it, because fields are never reordered or overlapped.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Check an overlay before it writes to a real chip',
      md: `An overlay with a wrong offset compiles cleanly, and its first write lands in a different register: a divisor written
into a control register, or an enable bit set in a peripheral you never meant to start. On a board, that can drive pins
or start hardware you haven't prepared for.

Before the first run on hardware, put a \`_Static_assert\` on the offset of every field and compare each one with the
register map in the manual. Then make the first run read-only: read the registers through the overlay straight after
reset (skipping any that change state when read, such as a receive data register) and compare the values with the
reset values in the manual. Writes come after the reads agree.`,
    },
    clab({
      title: 'Write: a UART through a register struct',
      prompt: `The overlay type and the \`UART0\` pointer are given. Implement:

- \`uart0_init(divisor)\`: store the divisor in \`BAUD\` and set the \`ENABLE\` bit (bit 0) of \`CTRL\` without clearing other bits.
- \`uart0_putc(c)\`: wait until \`TX_READY\` (bit 0 of \`STATUS\`) is 1, then write the character to \`DATA\`.

The program should transmit \`OK\` and a newline, and print the size of the register block.`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

typedef struct {
    volatile uint32_t DATA;      /* 0x00 */
    volatile uint32_t STATUS;    /* 0x04 */
    volatile uint32_t CTRL;      /* 0x08 */
    volatile uint32_t BAUD;      /* 0x0C */
} uart_regs_t;

#define UART0 ((uart_regs_t *)0x40001000u)

#define UART_STATUS_TX_READY (1u << 0)
#define UART_CTRL_ENABLE     (1u << 0)

static void uart0_init(uint32_t divisor)
{
    /* TODO */
}

static void uart0_putc(char c)
{
    /* TODO */
}

int main(void)
{
    UART0->CTRL = 1u << 1;       /* start-up code has already set RX_IRQ_EN (bit 1) */
    uart0_init(104);
    uart0_putc('O');
    uart0_putc('K');
    uart0_putc('\n');
    printf("%d\n", (int)sizeof(uart_regs_t));
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

typedef struct {
    volatile uint32_t DATA;      /* 0x00 */
    volatile uint32_t STATUS;    /* 0x04 */
    volatile uint32_t CTRL;      /* 0x08 */
    volatile uint32_t BAUD;      /* 0x0C */
} uart_regs_t;

#define UART0 ((uart_regs_t *)0x40001000u)

#define UART_STATUS_TX_READY (1u << 0)
#define UART_CTRL_ENABLE     (1u << 0)

static void uart0_init(uint32_t divisor)
{
    UART0->BAUD = divisor;
    UART0->CTRL |= UART_CTRL_ENABLE;
}

static void uart0_putc(char c)
{
    while ((UART0->STATUS & UART_STATUS_TX_READY) == 0) {
        /* transmitter busy */
    }
    UART0->DATA = (uint8_t)c;
}

int main(void)
{
    UART0->CTRL = 1u << 1;       /* start-up code has already set RX_IRQ_EN (bit 1) */
    uart0_init(104);
    uart0_putc('O');
    uart0_putc('K');
    uart0_putc('\n');
    printf("%d\n", (int)sizeof(uart_regs_t));
    return 0;
}
`,
      tests: [
        {
          name: 'UART configured, RX_IRQ_EN preserved, three bytes sent',
          uartTx: 'OK\n',
          stdout: '16\n',
          regs: { UART_BAUD: 104, UART_CTRL: 0x3 },
        },
      ],
      hints: [
        '`UART0` is a pointer to the struct. Which operator reaches a field through a pointer? And `main` has already set bit 1 of `CTRL`: which assignment operator keeps it?',
        'Registers are reached with `->`: `UART0->BAUD = divisor;`. Transmission is dropped while `ENABLE` is 0. Set it with `|=` in `uart0_init`; a plain `=` would clear `RX_IRQ_EN`.',
        'In `uart0_putc`, loop while `(UART0->STATUS & UART_STATUS_TX_READY) == 0`, then store to `UART0->DATA`. Without the wait, the `K` is written while the transmitter is still busy with the `O` and is lost.',
      ],
      explain: `\`UART0->CTRL\` is the 32-bit object at base + 8, exactly what the macro \`UART_CTRL\` in the predefined header names. The struct adds no code; it only lets the compiler compute the offsets. \`TX_READY\` drops for a short time after each write, so the polling loop is what makes consecutive characters arrive.`,
    }),
    walkLab,
    `## Unions: several types at one address

A \`union\` looks like a struct in the source, but it's laid out very differently: all its members start at offset 0
and share the same bytes. Its size is that of the largest member.

What happens if you write one member and then read another? The bytes are reinterpreted as the second member's type.
This is called **type punning**. C (since C99) permits it when the read is made **through the union object itself**
(\`v.bytes[0]\`), provided the bytes form a valid value of the member you read. C++ does not permit it at all.

The permission is narrow. Taking pointers to two different members and handing them to other code isn't covered by
it. The alignment lesson explains the rule behind that, which is called strict aliasing.

There are two legitimate uses for a union:

- **A value that is one of several kinds**, with a separate tag saying which (a message that carries either a temperature or an error code). You only read the member that was last written.
- **Looking at the bytes of a value**, for example to serialise it or to inspect its layout.

The second use exposes something that's a property of the *machine*, not of C: **byte order**, the order in which the
bytes of a multi-byte value are stored in memory. A **little-endian** CPU (every Cortex-M and RISC-V MCU in normal
configuration, the ESP32, x86) stores the least significant byte at the lowest address. A **big-endian** system stores
the most significant byte first, and so do most network protocols ("network byte order").

This union lets you see which kind of machine you're on:`,
    code(
      C`
#include <stdint.h>
#include <stdio.h>

typedef union {
    uint32_t word;
    uint8_t  bytes[4];
} word_view_t;

int main(void)
{
    word_view_t v;
    v.word = 0x11223344u;
    printf("%02X %02X %02X %02X\n", v.bytes[0], v.bytes[1], v.bytes[2], v.bytes[3]);
    printf("sizeof=%zu\n", sizeof(v));
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'On the little-endian host this prints "44 33 22 11" and "sizeof=4". A big-endian machine would print "11 22 33 44" from the same source. So the output depends on the CPU, even though the C is identical.',
      },
    ),
    {
      t: 'widget',
      name: 'endianness',
      props: { value: 0x11223344 },
      caption: 'Here is the same 32-bit value as it sits in little-endian memory and in big-endian memory.',
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Parsing a protocol by overlaying a struct or union on the bytes',
      md: `It's tempting to cast a receive buffer to a \`struct header *\` and read the fields. Three separate things can be wrong
when you do:

- The protocol's **byte order** may differ from the CPU's.
- The struct's **padding** may not match the wire layout.
- The buffer may not be **aligned** for the struct's wider fields.

Code like this can work on one compiler and target for years and then fail when either changes. Parse wire formats
explicitly, byte by byte, with shifts. The alignment lesson shows the pattern.`,
    },
    {
      t: 'predict',
      q: 'A packet carries a 16-bit length in **big-endian** order: the bytes `0x01 0x02` arrive in that order and are stored at `buf[0]` and `buf[1]`. A little-endian MCU executes `uint16_t len; memcpy(&len, buf, 2);`. What is `len`?',
      choices: [
        {
          t: '513 (0x0201)',
          ok: true,
          why: 'A little-endian CPU treats the byte at the lower address as the least significant. So `0x01` becomes the low byte and `0x02` the high byte.',
        },
        {
          t: '258 (0x0102)',
          why: "That's the value the sender meant. To get it, the first byte would have to be treated as the most significant, and a little-endian CPU doesn't do that.",
        },
        {
          t: '3',
          why: "The two bytes aren't added together. They occupy different positions within the 16-bit value, so one of them is worth 256 times its face value.",
        },
        {
          t: 'It depends on the compiler',
          why: "The compiler copies two bytes either way. How they're interpreted depends on the CPU's byte order, and that's fixed for a given MCU.",
        },
      ],
      reveal:
        'The portable way to decode this is `(uint16_t)((buf[0] << 8) | buf[1])`. The expression itself says which byte is the high one, so it gives 258 on every CPU.',
    },
    clab({
      title: 'Debug: a length that is far too large',
      prompt: `Packets on this link are \`[type][length high][length low][payload…]\`, with the 16-bit length in big-endian order. \`packet_length\` returns nonsense on Bench-MCU, which is little-endian.

Fix it so it prints \`len=258\` and \`len=16\`, on a CPU of either byte order.`,
      starter: C`
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static uint16_t packet_length(const uint8_t *pkt)
{
    uint16_t len;
    memcpy(&len, &pkt[1], sizeof(len));
    return len;
}

int main(void)
{
    static const uint8_t a[] = { 0x01, 0x01, 0x02, 0xAA };
    static const uint8_t b[] = { 0x02, 0x00, 0x10, 0xBB };

    printf("len=%d\n", packet_length(a));
    printf("len=%d\n", packet_length(b));
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static uint16_t packet_length(const uint8_t *pkt)
{
    return (uint16_t)(((uint16_t)pkt[1] << 8) | pkt[2]);
}

int main(void)
{
    static const uint8_t a[] = { 0x01, 0x01, 0x02, 0xAA };
    static const uint8_t b[] = { 0x02, 0x00, 0x10, 0xBB };

    printf("len=%d\n", packet_length(a));
    printf("len=%d\n", packet_length(b));
    return 0;
}
`,
      tests: [{ name: 'big-endian length decoded', stdout: 'len=258\nlen=16\n' }],
      hints: [
        'Write the two wrong results in hexadecimal and put them next to the two length bytes of each packet. What has happened to the bytes?',
        "`memcpy` into a `uint16_t` uses the CPU's own byte order. The protocol defines a different one.",
        'Build the value arithmetically: the first length byte shifted left by 8, ORed with the second.',
      ],
      explain: `\`memcpy\` (like a union or a pointer cast) reproduces the machine's byte order: \`01 02\` became \`0x0201\`. The shift-and-OR form states the protocol's order in the code and is independent of the CPU. A length that is 256 times too large, used unchecked as a copy size, is how a parsing mistake becomes a buffer overflow.`,
    }),
    {
      t: 'check',
      questions: [
        {
          q: 'A little-endian sensor sends the `uint16_t` value 1000 (`0x03E8`) by `memcpy`ing it into its packet. A big-endian gateway `memcpy`s the same two bytes into its own `uint16_t`. What value does the gateway see?',
          kind: 'code',
          choices: [
            {
              t: '`0xE803`',
              ok: true,
              why: 'The sender stores the low byte first, so the packet holds `E8 03`. The big-endian gateway treats the first byte as the high one and reads `0xE803`, which is 59395.',
            },
            {
              t: '`0x03E8`',
              why: "That would need both ends to share a byte order, or the code to fix one in the packet. Here `memcpy` keeps each CPU's own order, and the two orders differ.",
            },
            {
              t: '`0xE800`',
              why: 'That keeps the first byte in the right place for the gateway but loses the second. Both bytes are copied, and the `03` ends up as the low byte.',
            },
            {
              t: '`0x00E8`',
              why: 'That treats `E8` as the low byte, which is how the little-endian sender sees it. The gateway reads the first byte as the high one, and the second byte is copied too.',
            },
          ],
        },
      ],
    },
    `## Enums: named states

The third of these types is the simplest. An \`enum\` gives names to a set of integer constants, so that your
code can say \`LOCK_OPEN\` where it would otherwise say 10. The first name is 0 unless you say otherwise, and each
following one is one more than its predecessor.`,
    code(
      C`
#include <stdio.h>

typedef enum {
    LOCK_IDLE,          /* 0 */
    LOCK_AWAIT_PIN,     /* 1 */
    LOCK_OPEN = 10,
    LOCK_ALARM          /* 11 */
} lock_state_t;

static const char *state_name(lock_state_t s)
{
    switch (s) {
    case LOCK_IDLE:      return "idle";
    case LOCK_AWAIT_PIN: return "await-pin";
    case LOCK_OPEN:      return "open";
    case LOCK_ALARM:     return "alarm";
    default:             return "invalid";
    }
}

int main(void)
{
    lock_state_t s = LOCK_AWAIT_PIN;
    printf("%d %s\n", s, state_name(s));
    printf("%d %s\n", LOCK_ALARM, state_name(LOCK_ALARM));
    printf("%s\n", state_name((lock_state_t)99));
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'It prints "1 await-pin", "11 alarm", "invalid". The last line is the cast value 99 falling through to the default case.',
      },
    ),
    `Enums make state machines and command codes readable. There's a second benefit: with \`-Wall\`, GCC warns when a
\`switch\` over an enum misses a case (\`-Wswitch\`). You also need to know their limits:

- An enum variable is **just an integer**. Nothing stops it holding 99, whether that comes from a cast, a corrupted byte, or a deliberately glitched instruction. So always handle the unexpected value, with a \`default:\` that goes to a safe state.
- The **size** of an enum type is implementation-defined. GCC uses 4 bytes on most targets (RISC-V, Xtensa, x86, Arm Linux). With \`-fshort-enums\`, though, it uses the smallest integer type that fits, and the bare-metal Arm toolchain \`arm-none-eabi-gcc\` has that option **on by default** because the Arm EABI specifies it. The same enum can therefore be 1 byte in the firmware and 4 bytes in the PC test build. That's why you shouldn't put an enum type directly into a struct that describes a wire format or a register. Use \`uint8_t\` there and convert.
- For security-relevant states, values such as 0 and 1 are one bit-flip apart. The security section discusses choosing constants with a larger Hamming distance, which means constants that differ in more bits.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Firmware built with `arm-none-eabi-gcc` sends `struct { lock_state_t state; uint8_t battery; }` over a radio exactly as it lies in memory. A PC test tool built with GCC for x86 receives it into the same struct definition. What goes wrong?',
          kind: 'arch',
          choices: [
            {
              t: 'The enum is 1 byte in the firmware and 4 on the PC, so the layouts differ',
              ok: true,
              why: 'The Arm EABI makes enums as small as their values allow, while the x86 build uses 4 bytes. The PC expects `battery` at a different offset and a different struct size, so it decodes the wrong bytes.',
            },
            {
              t: 'Nothing, because both ends were compiled from the same struct definition',
              why: 'The same source can produce different layouts, because the size of an enum type is implementation-defined. Sharing a header does not make two toolchains agree.',
            },
            {
              t: 'The enumerator names are lost in transmission, so the PC cannot tell the states apart',
              why: 'Names never exist at run time. Only the integer values are stored and sent, so the names cannot be lost.',
            },
            {
              t: 'Only `LOCK_OPEN` and `LOCK_ALARM` arrive wrongly, because their values are above 1',
              why: 'The value of an enumerator does not decide how it travels. The problem is the size of the field, and it shifts every byte that comes after it.',
            },
          ],
        },
      ],
    },
    clab({
      title: 'Read: layout of a struct, a union and an enum',
      prompt: `**Predict first.** Bench-MCU aligns 4-byte types to 4 and 2-byte types to 2, and is little-endian. Write down all seven lines, then run.`,
      readOnly: true,
      starter: C`
#include <stdint.h>
#include <stdio.h>

typedef enum { ST_IDLE, ST_ARMED, ST_FIRING = 10, ST_FAULT } state_t;

typedef struct {
    uint8_t  tag;
    uint32_t value;
    uint16_t crc;
} record_t;

typedef union {
    uint32_t word;
    uint16_t half[2];
    uint8_t  bytes[4];
} view_t;

int main(void)
{
    printf("%d %d %d\n", ST_ARMED, ST_FIRING, ST_FAULT);

    record_t r;
    printf("%d\n", (int)sizeof(record_t));
    printf("%d %d\n", (int)((uint8_t *)&r.value - (uint8_t *)&r),
                      (int)((uint8_t *)&r.crc - (uint8_t *)&r));

    view_t v;
    v.word = 0x11223344u;
    printf("%02X %02X\n", v.bytes[0], v.bytes[3]);
    printf("%04X\n", v.half[1]);
    v.bytes[1] = 0xFF;
    printf("%08X\n", v.word);
    printf("%d\n", (int)sizeof(view_t));
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

typedef enum { ST_IDLE, ST_ARMED, ST_FIRING = 10, ST_FAULT } state_t;

typedef struct {
    uint8_t  tag;
    uint32_t value;
    uint16_t crc;
} record_t;

typedef union {
    uint32_t word;
    uint16_t half[2];
    uint8_t  bytes[4];
} view_t;

int main(void)
{
    printf("%d %d %d\n", ST_ARMED, ST_FIRING, ST_FAULT);

    record_t r;
    printf("%d\n", (int)sizeof(record_t));
    printf("%d %d\n", (int)((uint8_t *)&r.value - (uint8_t *)&r),
                      (int)((uint8_t *)&r.crc - (uint8_t *)&r));

    view_t v;
    v.word = 0x11223344u;
    printf("%02X %02X\n", v.bytes[0], v.bytes[3]);
    printf("%04X\n", v.half[1]);
    v.bytes[1] = 0xFF;
    printf("%08X\n", v.word);
    printf("%d\n", (int)sizeof(view_t));
    return 0;
}
`,
      tests: [{ name: 'output', stdout: '1 10 11\n12\n4 8\n44 11\n1122\n1122FF44\n4\n' }],
      hints: [
        'Enum values count up from the last explicit value.',
        'For the struct: where is the first multiple of 4 after the 1-byte `tag`? Is the total a multiple of 4?',
        'For the union: every member starts at the same address. On a little-endian machine `bytes[0]` is the *low* byte of `word`, and `half[1]` is its upper half.',
      ],
      explain: `\`ST_FAULT\` follows \`ST_FIRING = 10\`, so it is 11. The struct has three padding bytes after \`tag\` and two at the end: offsets 0, 4, 8, size 12. In the union the bytes in memory are \`44 33 22 11\`; \`half[1]\` covers the two upper bytes, \`0x1122\`; overwriting \`bytes[1]\` replaces the \`33\`. A union is as large as its largest member, 4 bytes.`,
    }),
    `## A field can hold a function: dispatch tables

So far every struct field has held data. A field can also say which code to run. That works because functions have
addresses too: a function's address is the address of its first instruction in flash.

A **function pointer** is a variable that holds one of those addresses. Its type records the parameters and the return
type, so the compiler checks a call through it the same way it checks any other call. The declaration syntax takes
some getting used to:

| Declaration | Read as |
|---|---|
| \`int (*fn)(int);\` | \`fn\` is a pointer to a function taking \`int\` and returning \`int\` |
| \`typedef void (*isr_t)(void);\` | \`isr_t\` is the type "pointer to a function with no parameters and no result" |
| \`int *fn(int);\` | **not** a pointer: a function that returns \`int *\`. The parentheses around \`*fn\` matter |

Using one takes no special syntax. The name of a function used without \`()\` converts to its address, and you call
through a pointer with the ordinary call syntax: \`fn = add_one; fn(3);\`.

You've already met two tables of function pointers without the name. The **interrupt vector table** is an array of
handler addresses that the CPU indexes with the interrupt number, and \`irq_attach(IRQ_TIMER, timer_isr)\` on Bench-MCU
stores one.

Now put a function pointer in a struct, and make an array of those structs. Each row pairs some data with the function
that handles it. That's a **dispatch table**, the standard firmware pattern for commands, protocol message types,
state handlers and driver interfaces. Here's one that picks a conversion routine for each channel:`,
    code(
      C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

typedef uint16_t (*convert_fn)(uint16_t raw);          /* one conversion routine */

static uint16_t to_millivolts(uint16_t raw) { return (uint16_t)((uint32_t)raw * 3300u / 4095u); }
static uint16_t to_percent(uint16_t raw)    { return (uint16_t)((uint32_t)raw * 100u / 4095u); }

typedef struct {
    uint8_t     channel;
    const char *unit;
    convert_fn  convert;                               /* which routine this channel uses */
} channel_cfg_t;

static const channel_cfg_t channels[] = {
    { 0, "mV", to_millivolts },
    { 3, "%",  to_percent    },
    { 5, "?",  NULL          },                        /* not configured */
};

int main(void)
{
    for (size_t i = 0; i < sizeof(channels) / sizeof(channels[0]); i++) {
        const channel_cfg_t *c = &channels[i];
        if (c->convert == NULL) {
            printf("ch%d: no conversion\n", c->channel);
            continue;
        }
        printf("ch%d: %d %s\n", c->channel, c->convert(2048), c->unit);
    }
    printf("entry size %zu\n", sizeof(channel_cfg_t));
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'It prints "ch0: 1650 mV", "ch3: 50 %", "ch5: no conversion", then "entry size 24" on the 64-bit host (the entry holds two 8-byte pointers). On a 32-bit MCU an entry is 12 bytes.',
        explain: [
          {
            lines: '5',
            md: "The typedef names the pointer type once, so you don't have to repeat the awkward syntax. Without it the struct field would be written `uint16_t (*convert)(uint16_t raw);`.",
          },
          {
            lines: '16-20',
            md: 'The table is `const`, so the linker places it in flash. Each row stores the address of a function. To add a channel, you add a row, and the loop below needs no change.',
          },
          {
            lines: '26-29',
            md: 'You have to check a null function pointer like any other pointer. Calling through it branches to address 0.',
          },
          {
            lines: '30',
            md: "`c->convert(2048)` loads the address from the table entry and performs an indirect call (`blx` on Arm, `jalr` on RISC-V). The compiler can't inline it, and that's the price you pay for the flexibility.",
          },
        ],
      },
    ),
    {
      t: 'callout',
      kind: 'security',
      title: 'A function pointer in RAM is a target',
      md: `A function pointer decides where the CPU goes next. Suppose it lives in writable memory next to a buffer. Then an
out-of-bounds write can replace it, and the next call through it runs code of the attacker's choosing.

Three habits follow from that. Keep dispatch tables \`const\` (flash). Validate any index or key from outside *before*
using it to select an entry. And never call through an entry without checking it for \`NULL\`.

One more rule: calling through a pointer whose type doesn't match the function's real signature is undefined
behaviour, even if a cast makes the compiler accept it.`,
    },
    dispatchLab,
    {
      t: 'exercise',
      prompt:
        'You must describe a register block with `CTRL` at offset 0x00, `STATUS` at 0x04, nothing documented at 0x08 and 0x0C, and `DATA` at 0x10. Write the struct, and one line that makes the compiler verify the offset of `DATA`.',
      hints: [
        'The compiler places fields one after another. So to move `DATA` to offset 0x10, something 8 bytes long has to occupy 0x08 to 0x0F.',
        'The conventional filler is an array: `uint32_t reserved[2];`.',
        'For the check, `_Static_assert(offsetof(type, field) == value, "message");` fails the build if the layout is wrong.',
      ],
      solution:
        '`typedef struct { volatile uint32_t CTRL; volatile uint32_t STATUS; uint32_t reserved[2]; volatile uint32_t DATA; } dev_regs_t;` and `_Static_assert(offsetof(dev_regs_t, DATA) == 0x10, "DATA offset");` (with `<stddef.h>` included). If you forgot the reserved words, `DATA` would land at 0x08 and every access would silently hit the wrong register. The assert is there to catch exactly that at build time.',
    },
    `## A harder case: one driver, two byte orders

Here's a situation that brings the byte-order material together. A sensor library must run on a little-endian
Cortex-M and be unit-tested on a build server, and one customer uses a big-endian processor. The sensor's registers
are big-endian.

Suppose the library assembles values with shifts (\`(hi << 8) | lo\`). Then the same source is correct on all three
machines with no \`#ifdef\`. Now suppose it uses a union or a pointer cast. Then it needs a byte swap on two of the
three machines, and a compile-time switch to know which.

The reason is that arithmetic on values is independent of byte order, while looking at a value's bytes in memory
isn't. Prefer arithmetic whenever data crosses a wire or is stored for another system to read.`,
    {
      t: 'worked',
      title: 'Decoding an image length before erasing flash',
      problem: `An update packet starts with a 4-byte image length in big-endian order. A little-endian MCU has received the bytes
\`00 01 86 A0\` into \`buf[0]\` to \`buf[3]\`. The flash slot that will hold the image is 131 072 bytes (128 KiB), and
erasing it destroys whatever image is there now. Decode the length, and decide whether the erase may start. The code is a
sketch: \`SLOT_SIZE\` and \`reject_update\` stand for your project's own names.`,
      code: `uint32_t len = ((uint32_t)buf[0] << 24) | ((uint32_t)buf[1] << 16)
             | ((uint32_t)buf[2] << 8)  |  (uint32_t)buf[3];
if (len == 0 || len > SLOT_SIZE) {
    reject_update();
}`,
      lang: 'c',
      steps: [
        {
          ask: 'What does each byte contribute to the value?',
          md: '`0x00 << 24` = 0. `0x01 << 16` = `0x10000` = 65 536. `0x86 << 8` = `0x8600` = 34 304. `0xA0` = 160. ORed together that is `0x000186A0`, and 65 536 + 34 304 + 160 = 100 000 bytes.',
        },
        {
          ask: 'Why is each byte cast to uint32_t before it is shifted?',
          md: 'Without the cast, a `uint8_t` is promoted to `int`. A first byte of `0x80` or more shifted left by 24 would then overflow a signed 32-bit `int`, which is undefined behaviour. Shifting a `uint32_t` is fully defined.',
        },
        {
          ask: 'What would memcpy into a uint32_t have produced on this MCU?',
          md: 'The CPU would take `buf[0]` as the low byte: `0xA0860100`, which is 2 693 136 640. A driver that trusted that number would plan to write about 2.5 GiB into a 128 KiB slot.',
        },
        {
          ask: 'May the erase start?',
          md: '100 000 is not 0 and is at most 131 072, so the length passes. The same check rejects 2 693 136 640, so it catches a byte-order bug as well as a corrupt or hostile packet, and it does so before a single flash sector has been erased.',
        },
      ],
      takeaway:
        'Decode wire values with shifts on unsigned types, and check every length against the space it will occupy before any step that cannot be undone, such as an erase.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Changing a struct that devices already store or send',
      md: `Reordering or resizing a struct is harmless while its bytes stay inside one program run. Once the bytes are saved in
flash (a settings record, a log) or sent to other devices, the next firmware version reads old bytes with a new layout,
and units in the field can start up with nonsense settings.

Serialise stored and transmitted data field by field with shifts, include a format version number, and fall back to safe
defaults when the version is one the code does not know. Before rolling an update out, install it on a test unit that
holds data written by the old firmware, and check that the unit still starts with the right settings.`,
    },
    {
      t: 'refs',
      items: [
        {
          title:
            'C11 draft N1570 §6.7.2.1 (structure and union specifiers), §6.7.2.2 (enumerations), §6.5.2.3 footnote 95 (union type punning)',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
        {
          title: 'Arm CMSIS-Core: device header file and peripheral structs',
          url: 'https://arm-software.github.io/CMSIS_6/latest/Core/group__peripheral__gr.html',
        },
        {
          title: 'GCC manual: structures, unions, enumerations and bit-fields implementation',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Structures-unions-enumerations-and-bit-fields-implementation.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'On a 32-bit MCU, what is `sizeof(struct { uint8_t a; uint32_t b; uint8_t c; })`?',
      kind: 'code',
      choices: [
        {
          t: '12',
          ok: true,
          why: 'Walk through it: `a` at 0, three bytes of padding, `b` at 4 to 7, `c` at 8, then three trailing padding bytes to make the size a multiple of 4.',
        },
        {
          t: '6',
          why: "That's the sum of the field sizes. But the 4-byte field has to start at a multiple of 4, and that forces padding in.",
        },
        {
          t: '8',
          why: "This forgets that `c` comes after `b` in memory. The compiler never reorders fields, so it doesn't move `c` into the gap after `a`.",
        },
        {
          t: '16',
          why: 'That rounds each of the three fields up to a full word and adds one more. Only the struct as a whole is rounded, to its own alignment of 4: the 9 bytes of fields and internal padding become the next multiple of 4.',
        },
      ],
    },
    {
      q: 'Why must each field of a peripheral register struct be declared `volatile`?',
      kind: 'concept',
      choices: [
        {
          t: 'So the compiler must perform every read and write exactly as written',
          ok: true,
          why: 'Without it, the optimiser may cache a status value in a CPU register and never look at the hardware again, or merge two writes into one.',
        },
        {
          t: "To place the struct at the peripheral's address instead of in RAM",
          why: 'The address comes from casting the base address to a pointer. `volatile` says nothing about where an object is located.',
        },
        {
          t: 'To prevent the compiler from inserting padding between the fields',
          why: "Padding is decided by the field types and their alignment. Qualifiers don't alter the layout.",
        },
        {
          t: 'To make each access atomic with respect to interrupt handlers',
          why: 'A read-modify-write on a `volatile` field is still three separate steps, and an interrupt can come between them.',
        },
      ],
    },
    {
      q: 'A union has members `uint32_t w` and `uint8_t b[4]`. On a little-endian MCU, after `u.w = 0xCAFE0001;`, what is `u.b[3]`?',
      kind: 'code',
      choices: [
        {
          t: '0xCA',
          ok: true,
          why: 'On a little-endian machine the most significant byte is stored at the highest address, and in this array that is index 3.',
        },
        {
          t: '0x01',
          why: "That's the least significant byte. A little-endian machine stores it at the lowest address, which is index 0.",
        },
        { t: '0xFE', why: "That's the second most significant byte, and it lives at index 2." },
        { t: '0x00', why: 'The zero byte is the second least significant one, so it sits at index 1.' },
      ],
    },
    {
      q: 'A state variable of enum type is read in a `switch` with a case for every enumerator and no `default`. A memory corruption sets it to 37. What happens?',
      kind: 'security',
      choices: [
        {
          t: 'No case matches, so the switch is skipped and execution continues after it',
          ok: true,
          why: 'An enum variable can hold any value of its underlying integer type. Without a `default`, an unexpected value passes through the switch silently, and the code after it runs as if nothing were wrong.',
        },
        {
          t: 'The program faults, because 37 is not a valid value for the enum type',
          why: 'C does no run-time validation of enum values. Nothing in the program notices that 37 has no name.',
        },
        {
          t: 'The first case is executed, because it is the fallback when nothing matches',
          why: "A switch jumps only to a matching label or to `default`. It doesn't pick the nearest case or the first one.",
        },
        {
          t: 'The compiler prevents this at build time by checking every enumerator',
          why: "The compiler can warn you about enumerators with no case. It can't know what value memory will contain at run time.",
        },
      ],
    },
    {
      q: 'A message handler table is `static handler_fn handlers[4];` in RAM, and the receive code calls `handlers[msg_type](payload);` where `msg_type` is a byte taken from the packet. What is the most serious problem?',
      kind: 'security',
      choices: [
        {
          t: 'A `msg_type` of 4 or more calls through whatever bytes lie after the table',
          ok: true,
          why: 'The index comes from outside and is never checked. So the CPU loads an "address" from memory that isn\'t part of the table and branches to it. Before the call, check `msg_type < 4` and that the entry isn\'t `NULL`.',
        },
        {
          t: 'An indirect call is slower than a `switch`, so messages may be handled too late',
          why: "An indirect call costs a few cycles more than a direct one. That's a performance detail, and it's small next to the other problems on offer.",
        },
        {
          t: 'Function pointers cannot be stored in an array, only in a struct',
          why: 'An array of function pointers is valid C. The interrupt vector table is exactly that.',
        },
        {
          t: 'The table is `static`, so handlers defined in other source files cannot be called through it',
          why: '`static` makes the *name* of the table private to its file. A pointer stored in it can hold the address of any function of the right type, wherever that function is defined.',
        },
      ],
    },
    {
      q: 'Why is casting a received byte buffer to a `struct packet *` a fragile way to parse a protocol?',
      kind: 'concept',
      choices: [
        {
          t: 'Padding, byte order and alignment are set by the compiler and CPU, not by the protocol',
          ok: true,
          why: 'Any of the three can differ from the wire format, and they change when the target or the compiler options change.',
        },
        {
          t: 'A struct cannot contain `uint8_t` fields, so single bytes of the packet are lost',
          why: 'A struct can hold `uint8_t` fields without any trouble. The difficulty comes from the wider fields and the gaps around them.',
        },
        {
          t: 'The cast copies the whole buffer into a new struct, which is slow and uses the stack',
          why: 'A pointer cast copies nothing. It only changes how the same bytes are interpreted.',
        },
        {
          t: 'Casting between pointer types is a compile error in standard C, so it needs an extension',
          why: 'C accepts explicit pointer casts between object types without complaint, and that is why this mistake is so common.',
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ lesson 7 */
const volatileConst: Lesson = {
  id: 'ec-volatile-const',
  title: 'volatile and const',
  minutes: 55,
  summary:
    "We'll look at what the optimiser is entitled to do with memory it thinks it understands, how volatile stops it, where const data lives, and why volatile is not a lock.",
  skills: ['ec-volatile', 'ec-const-placement'],
  blocks: [
    `## What volatile and const tell the compiler

\`volatile\` and \`const\` are **type qualifiers**: keywords you add to a type to tell the compiler something extra
about how the object is used.

- \`volatile\` tells the compiler that an object can change, or that accessing it has effects, outside what the compiler can see in the code.
- \`const\` tells it that the program will not write to the object.

Firmware needs \`volatile\` on peripheral registers and on variables shared with interrupt handlers. It uses \`const\`
to keep data in flash and to state which functions only read their inputs.

A missing \`volatile\` has a typical signature: the code works without optimisation and fails with it. Here's how that looks in practice. Some firmware waits for a button interrupt before
starting a measurement. The interrupt handler sets a flag, and \`main\` waits for it. During development (\`-O0\`) it
works. The release build (\`-O2\`) hangs for ever in the wait loop, although the handler demonstrably runs. Here's the
wait function:`,
    code(
      C`
#include <stdbool.h>

bool data_ready;            /* set by an interrupt handler elsewhere */

void wait_for_data(void)
{
    while (!data_ready) {
        /* wait */
    }
}
`,
      'reviewed',
      {
        caption:
          'This file was compiled with gcc 13.3 (x86-64) using -Wall -Wextra -std=c11 -O2 -S to produce the assembly below. It was not run: it has no main, and the optimised version does not terminate.',
      },
    ),
    `## What the compiler is allowed to assume

To see why the loop hangs, you need to know what the compiler has promised you. It's less than you might expect. The C
standard describes the behaviour of a program as if it ran on an "abstract machine", and lets the compiler generate
**any** instructions that produce the same observable behaviour. In that model, an ordinary variable changes only when
the program's own visible code changes it.

Now look at \`wait_for_data\` the way the compiler does. Inside it, nothing assigns to \`data_ready\`, and the loop
calls no function that might. So the compiler concludes that the value can't change while the loop runs.

From there the optimisation is logical: read the flag **once**, and if it was false, loop without ever looking again.
This is the code GCC generated at \`-O2\`:`,
    {
      t: 'code',
      lang: 'asm',
      status: 'host-tested',
      caption:
        'This is the output of gcc 13.3 -O2 -S for x86-64, with the assembler directives removed. The compiler and flags are the ones used on a PC. An Arm or RISC-V build shows the same structure with different mnemonics.',
      code: C`
wait_for_data:
	endbr64
	cmpb	$0, data_ready(%rip)
	jne	.L1
.L3:
	jmp	.L3
.L1:
	ret
`,
      explain: [
        {
          lines: '3-4',
          md: "This is one load-and-compare of `data_ready`. If it's already non-zero, the code jumps to the `ret`.",
        },
        {
          lines: '5-6',
          md: '`.L3: jmp .L3` is an unconditional jump to itself. The flag is never read again, so the interrupt handler can set it as often as it likes and the loop will not notice.',
        },
      ],
    },
    `The compiler isn't wrong here. The program told it nothing about interrupts, so it had no reason to expect the flag
to change. And at \`-O0\` the compiler reloads every variable on every use, which is why the bug is invisible in a
debug build.

## volatile: every access is observable

The fix is to tell the compiler what it's missing. Declaring the object \`volatile\` says that it may change in ways
the compiler can't see, and that reads and writes may have effects of their own.

The rule that follows from that is strict: **every read and every write in the source must be performed, exactly once
each, in the order written.** Here's the same function with \`volatile bool data_ready;\` and the same flags:`,
    {
      t: 'code',
      lang: 'asm',
      status: 'host-tested',
      caption: 'This comes from the same compiler and flags, with the single change `volatile bool data_ready;`.',
      code: C`
wait_for_data:
	endbr64
.L2:
	movzbl	data_ready(%rip), %eax
	testb	%al, %al
	je	.L2
	ret
`,
      explain: [
        {
          lines: '3-6',
          md: "The load from `data_ready` is now inside the loop. Each pass fetches the byte from memory again, tests it, and loops while it's zero. When the handler sets the flag, the next pass sees it.",
        },
      ],
    },
    {
      t: 'figure',
      caption:
        'The two listings above on one timeline (spacing illustrative): without volatile the flag is read once before the loop; with volatile it is read on every pass, so the first read after the handler runs sees 1.',
      svg: `<svg viewBox="0 0 680 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<text x="10" y="16">Without volatile (-O2): one read before the loop</text>
<text x="10" y="67" fill="var(--muted)">main</text>
<path d="M60 62 H660" fill="none" stroke="var(--line)" stroke-width="2"/>
<path d="M400 24 V76" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="5 4"/>
<text x="410" y="16" fill="var(--warn)">ISR sets flag = 1</text>
<rect x="75" y="52" width="10" height="20" fill="var(--link)"/>
<text x="80" y="46" text-anchor="middle">0</text>
<text x="110" y="92" fill="var(--bad)">jmp to itself: the flag is never read again</text>
<text x="10" y="136">With volatile: a read on every pass</text>
<text x="10" y="187" fill="var(--muted)">main</text>
<path d="M60 182 H660" fill="none" stroke="var(--line)" stroke-width="2"/>
<path d="M400 144 V196" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="5 4"/>
<text x="410" y="136" fill="var(--warn)">ISR sets flag = 1</text>
<rect x="75" y="172" width="10" height="20" fill="var(--link)"/>
<text x="80" y="166" text-anchor="middle">0</text>
<rect x="155" y="172" width="10" height="20" fill="var(--link)"/>
<text x="160" y="166" text-anchor="middle">0</text>
<rect x="235" y="172" width="10" height="20" fill="var(--link)"/>
<text x="240" y="166" text-anchor="middle">0</text>
<rect x="315" y="172" width="10" height="20" fill="var(--link)"/>
<text x="320" y="166" text-anchor="middle">0</text>
<rect x="465" y="172" width="10" height="20" fill="var(--link)"/>
<text x="470" y="166" text-anchor="middle">1</text>
<text x="490" y="212" fill="var(--ok)">loop exits</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In this file `tx_done` is a plain `static bool` that the UART interrupt handler sets to `true`. `start_tx` is defined in the same file and only writes a `volatile` transmit register. What may `send` do at -O2?',
          code: `void send(uint8_t c)
{
    tx_done = false;
    start_tx(c);
    while (!tx_done) {
        /* wait */
    }
}`,
          lang: 'c',
          kind: 'code',
          choices: [
            {
              t: 'Write the register, then loop for ever without reading the flag',
              ok: true,
              why: 'The compiler can see all of `start_tx`, and it does not touch `tx_done`. So the flag is still `false` as far as the compiler knows, and the loop can become a jump to itself. GCC 13 at -O2 generates exactly that for this code.',
            },
            {
              t: 'Work correctly, because the call to `start_tx` forces the flag to be reloaded',
              why: 'A call forces a reload only when the compiler cannot see what the callee does. Here the callee is in the same file, so the compiler knows the flag is untouched.',
            },
            {
              t: 'Skip the register write, because nothing reads the value it stores',
              why: 'The transmit register is `volatile`, so every write to it is observable and must be kept. It is the plain flag that the compiler is free to treat as ordinary memory.',
            },
            {
              t: 'Return at once, because the handler sets the flag to `true` somewhere',
              why: 'The compiler does not reason about when an interrupt handler runs. It has no reason to assume the flag changes during `send`, in either direction.',
            },
          ],
        },
      ],
    },
    `## Where volatile is required

There are three places where you need it:

1. **Memory-mapped peripheral registers.** A status register changes because of hardware events, so it must be re-read. And writes matter too: two writes of the same value to a data register send two bytes, so the compiler must not merge them. This is why \`REG32\` in the Bench-MCU header and every CMSIS register field are \`volatile\`.
2. **Variables shared between an interrupt handler and the main program** (or between tasks, when they aren't protected by something that already forces reloading).
3. **Variables a debugger or another agent modifies**, and deliberately "useless" loops such as a crude delay counter that the optimiser would otherwise delete.

One point of syntax. \`volatile\` qualifies a type the same way \`const\` does, and the same right-to-left reading
applies. \`volatile uint32_t *p\` is a pointer to a volatile register, which is the usual case.
\`uint32_t *volatile p\` is a volatile pointer variable to ordinary memory, which you'll rarely want.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'volatile is not atomicity',
      md: `An operation is **atomic** if nothing can interrupt it part-way. \`volatile\` doesn't give you that.

\`volatile uint32_t count;\` followed by \`count++;\` still compiles to a load, an add and a store. An interrupt between
the load and the store can change \`count\`, and the store then overwrites that change. On an 8- or 16-bit MCU even
*reading* a \`volatile uint32_t\` takes several instructions and can catch the value half-updated.

So \`volatile\` makes the accesses happen, and it does nothing to keep them together. The interrupt lesson covers what
does.`,
    },
    {
      t: 'predict',
      q: 'A receive routine is compiled at -O2. `UART_DATA` is declared **without** volatile as `#define UART_DATA (*(uint32_t *)0x40001000u)`. What is the compiler entitled to do with this code?',
      code: C`
uint8_t a = (uint8_t)UART_DATA;   /* first received byte  */
uint8_t b = (uint8_t)UART_DATA;   /* second received byte */`,
      choices: [
        {
          t: 'Read the register once and use the same value for both `a` and `b`',
          ok: true,
          why: 'To the compiler these are two reads of the same ordinary memory location, with nothing in between that could change it. That makes the second read redundant.',
        },
        {
          t: 'Nothing unusual: two reads are written, so two reads are generated',
          why: 'That guarantee exists only for volatile objects. For ordinary memory the compiler preserves results, and it is free to drop individual accesses.',
        },
        {
          t: 'Reject the code, because the address is not a declared variable',
          why: "Casting an integer to a pointer and dereferencing it is valid C. The compiler accepts it, and it has no idea what's at the address.",
        },
        {
          t: 'Swap the order of the two reads',
          why: "Reordering wouldn't gain the compiler anything, because the two reads look identical to it. Think about what it can save when two operations look identical.",
        },
      ],
      reveal:
        'Each read of this register pops a byte from the receive buffer. So if the compiler merges the reads, you lose one byte and get another one twice. With `volatile`, both reads are kept.',
    },
    `## const: a promise not to write

\`volatile\` was about what the compiler can't see. \`const\` goes the other way: you're giving the compiler a promise.
It says the program will not modify an object through that name, and the compiler rejects attempts to do so. In
firmware it has two further consequences.

**Placement.** An object defined \`const\` at file scope (or \`static const\`), with an initialiser, doesn't need to
be writable. So the toolchain puts it in the \`.rodata\` section ("read-only data"), which the linker script locates in
**flash**.

Compare that with a table that isn't const. A non-const initialised table lives in RAM *and* has its initial values
stored in flash to be copied at start-up, so it costs both. The numbers add up quickly: on an MCU with 16 KiB of RAM,
a 4 KiB lookup table declared without \`const\` uses a quarter of it. String literals also live in flash.

**Interfaces.** A \`const uint8_t *\` parameter documents that a function only reads its input, and the compiler
enforces it.

Two things \`const\` is not. It doesn't mean "compile-time constant". And it isn't a security boundary: a cast can
remove it, and writing to an object that was *defined* const is undefined behaviour. On an MCU the write goes to a
flash address, where it's ignored or raises a fault, depending on the chip.

This example puts one object in each place:`,
    code(
      C`
#include <stdint.h>
#include <stdio.h>

static const uint16_t sine_lut[8] = { 0, 707, 1000, 707, 0, 707, 1000, 707 };  /* .rodata: flash */
static uint16_t       gain_table[4] = { 1, 2, 4, 8 };                           /* .data: RAM + flash copy */
static uint32_t       sample_count;                                             /* .bss: RAM, zeroed at start-up */

int main(void)
{
    const char *version = "v1.2";         /* pointer in RAM/stack, characters in flash */
    char        editable[] = "v1.2";      /* 5 bytes on the stack, copied from flash    */

    editable[1] = '9';
    gain_table[0] = 3;
    sample_count++;
    printf("%s %s %u %u %u\n", version, editable,
           (unsigned)sine_lut[1], (unsigned)gain_table[0], (unsigned)sample_count);
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'It prints "v1.2 v9.2 707 3 1". The section names in the comments are what a typical GCC linker script does with each definition on an MCU. On the PC they are separate regions of the process image.',
        explain: [
          {
            lines: '4',
            md: 'This table is never written, so it can stay in flash and be read in place. It takes no RAM and needs no start-up copy.',
          },
          {
            lines: '5',
            md: 'This one is writable and initialised, so it needs both memories: the start-up code copies its initial values from flash into RAM before `main` runs.',
          },
          {
            lines: '10-11',
            md: "These two look alike and aren't. `version` points at a string literal, which must not be modified. `editable` is an array initialised *from* the literal, so its bytes are ordinary writable memory.",
          },
        ],
      },
    ),
    {
      t: 'figure',
      caption:
        'Where the objects from the example end up on a typical MCU. The order of the sections inside each memory is illustrative; the linker script decides it.',
      svg: `<svg viewBox="0 0 680 262" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<text x="140" y="22" text-anchor="middle">Flash</text>
<text x="540" y="22" text-anchor="middle">RAM</text>
<rect x="10" y="36" width="260" height="40" fill="var(--surface)" stroke="var(--copper)"/>
<text x="24" y="62">.text: code</text>
<rect x="410" y="36" width="260" height="40" fill="var(--surface)" stroke="var(--link)"/>
<text x="424" y="62">stack: version, editable[]</text>
<rect x="10" y="92" width="260" height="40" fill="var(--surface)" stroke="var(--copper)"/>
<text x="24" y="118">.rodata: sine_lut, literals</text>
<rect x="410" y="92" width="260" height="40" fill="var(--surface)" stroke="var(--link)"/>
<text x="424" y="118">.bss: sample_count = 0</text>
<rect x="10" y="148" width="260" height="40" fill="var(--surface)" stroke="var(--copper)"/>
<text x="24" y="174">.data image: 1, 2, 4, 8</text>
<rect x="410" y="148" width="260" height="40" fill="var(--surface)" stroke="var(--link)"/>
<text x="424" y="174">.data: gain_table</text>
<path d="M274 168 H398" fill="none" stroke="currentColor" stroke-width="2"/>
<path d="M406 168 l-10 -5 v10 z" fill="currentColor"/>
<text x="340" y="160" text-anchor="middle">copied before</text>
<text x="340" y="188" text-anchor="middle">main runs</text>
<text x="340" y="226" text-anchor="middle">const data is read in place from flash.</text>
<text x="340" y="250" text-anchor="middle">Initialised variables cost flash (the image) and RAM (the copy).</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A message table is defined at file scope as `const char *msgs[] = { "ok", "fail" };` and never changed. Where does a typical MCU toolchain put the array of pointers itself?',
          kind: 'code',
          choices: [
            {
              t: 'In RAM, with a copy of its initial values in flash',
              ok: true,
              why: 'Read it right to left: `msgs` is an array of pointers to `const char`. The characters are constant but the pointers are not, so the array is writable initialised data. `const char *const msgs[]` makes the pointers constant too, and then the whole table can stay in flash.',
            },
            {
              t: 'In flash, because the declaration contains `const`',
              why: 'Here `const` applies to the characters the pointers point at. The pointers themselves are writable, so the toolchain has to give them RAM.',
            },
            {
              t: 'On the stack, because the table is built when it is first used',
              why: 'An object defined at file scope has static storage duration. Nothing builds it at run time; it exists for the whole run of the program.',
            },
            {
              t: 'In `.bss`, because pointers are zero until start-up fills them in',
              why: '`.bss` holds objects with no initialiser. This array has initial values, and those have to be kept in non-volatile memory and copied.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Adding up flash and RAM from four definitions',
      problem: `A module on a 32-bit MCU has these four file-scope definitions. The program never writes to \`cal\`. How much flash
and how much RAM do they cost (leaving out code), and what changes if you make \`cal\` const?`,
      code: `static const uint16_t lut[256] = { /* ... */ };
static uint8_t        log_buf[1024];
static uint32_t       cal[16] = { /* ... */ };
const char            banner[] = "Sensor v2.1";`,
      lang: 'c',
      steps: [
        {
          ask: 'Which section does each object go to, and how big is it?',
          md: '`lut`: `.rodata`, 256 × 2 = 512 bytes of flash. `log_buf`: `.bss`, 1 024 bytes of RAM and no flash, because start-up code only has to zero it. `cal`: `.data`, 16 × 4 = 64 bytes of RAM plus a 64-byte image in flash. `banner`: `.rodata`, 11 characters plus the terminating zero, 12 bytes of flash.',
        },
        {
          ask: 'What are the totals?',
          md: 'Flash: 512 + 64 + 12 = 588 bytes. RAM: 1 024 + 64 = 1 088 bytes.',
        },
        {
          ask: 'What changes when cal becomes const?',
          md: '`cal` moves to `.rodata`. Flash stays at 588 bytes, because its 64 bytes are now the table itself instead of an image of it. RAM drops to 1 024 bytes, and the start-up code has 64 fewer bytes to copy.',
        },
        {
          ask: 'How do you confirm the numbers for a real build?',
          md: 'Read the section sizes from the map file or the `size` tool. Compiling these four definitions on the PC with `gcc -fno-pic -c` and listing the symbols with `objdump -t` shows the same sizes in the same sections: 0x200, 0x400, 0x40 and 0xc bytes.',
        },
      ],
      takeaway:
        'Count `.rodata` once in flash, `.bss` once in RAM, and `.data` in both. Every table the program never writes is a candidate for `const`, which takes it out of the RAM column.',
    },
    `## const volatile: read-only hardware

Can something be both \`const\` and \`volatile\`? It sounds contradictory, but the two qualifiers answer different
questions, so they combine naturally. \`const\` says *this code* will not write. \`volatile\` says *something else* may
change the value. A read-only status or input register is exactly that:

\`#define GPIO_IN_REG (*(const volatile uint32_t *)0x40000008u)\`

With this definition the compiler will reject \`GPIO_IN_REG = 1;\` and will re-read the register every time it's used.
CMSIS spells these combinations \`__I\` (\`volatile const\`), \`__O\` (\`volatile\`, write-only by convention) and
\`__IO\` (\`volatile\`).`,
    {
      t: 'check',
      questions: [
        {
          q: 'With these definitions, which call makes GCC warn that it discards a qualifier?',
          code: `#define GPIO_IN_REG  (*(const volatile uint32_t *)0x40000008u)
#define GPIO_OUT_REG (*(volatile uint32_t *)0x40000004u)

uint32_t reg_read(const volatile uint32_t *reg);
void     reg_set(volatile uint32_t *reg, uint32_t mask);`,
          lang: 'c',
          kind: 'code',
          choices: [
            {
              t: '`reg_set(&GPIO_IN_REG, 1u);`',
              ok: true,
              why: '`&GPIO_IN_REG` is a `const volatile uint32_t *`, and `reg_set` takes a pointer it may write through. The call would drop the `const`, so GCC warns. The qualifier has kept a read-only register away from a function that writes.',
            },
            {
              t: '`reg_read(&GPIO_IN_REG);`',
              why: 'The argument has exactly the qualifiers the parameter asks for, so nothing is dropped and nothing is reported.',
            },
            {
              t: '`reg_read(&GPIO_OUT_REG);`',
              why: 'Adding `const` on the way into a function is always allowed. The function promises not to write, which is fine for a register that could be written.',
            },
            {
              t: '`reg_set(&GPIO_OUT_REG, 1u);`',
              why: 'A `volatile uint32_t *` matches the parameter exactly, so this call compiles without a diagnostic.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'When to add volatile, and when not',
      md: `Add it to registers, and to data that really is shared with an interrupt handler.

Do **not** sprinkle it on variables "to be safe" or to make a bug go away. It has a cost: every access to a volatile
object is a real memory access, so the optimiser can no longer keep the value in a CPU register, and the code gets
slower and larger.

There's a diagnostic point here too. If adding \`volatile\` to an unrelated variable fixes a problem, the real cause is
elsewhere (usually undefined behaviour or a race) and has only been hidden.`,
    },
    clab({
      title: 'Debug: writing to a string that lives in flash',
      prompt: `\`capitalise\` upper-cases the first letter of a string in place. The program stops with a bus fault instead of printing \`Hello\`.

Read the fault message: which address was written, and which memory region is that (see the memory map in \`docs/BENCH_MCU.md\`)? Fix \`main\` so the string is writable. Do not change \`capitalise\`.`,
      starter: C`
#include <stdio.h>

static void capitalise(char *s)
{
    if (s[0] >= 'a' && s[0] <= 'z') {
        s[0] = (char)(s[0] - 'a' + 'A');
    }
}

int main(void)
{
    char *greeting = "hello";
    capitalise(greeting);
    puts(greeting);
    return 0;
}
`,
      solution: C`
#include <stdio.h>

static void capitalise(char *s)
{
    if (s[0] >= 'a' && s[0] <= 'z') {
        s[0] = (char)(s[0] - 'a' + 'A');
    }
}

int main(void)
{
    char greeting[] = "hello";
    capitalise(greeting);
    puts(greeting);
    return 0;
}
`,
      tests: [{ name: 'the string is modified in RAM', stdout: 'Hello\n' }],
      hints: [
        'Look up the faulting address in the Bench-MCU memory map. Which region is it in, and what kind of data does the toolchain put there?',
        'The address starts with `0x0800`: flash, where string literals are stored. `char *greeting = "hello";` makes a pointer to the literal itself. No writable copy exists.',
        'Declare an array instead: `char greeting[] = "hello";` reserves six bytes on the stack and copies the literal into them.',
      ],
      explain: `A string literal is constant data in flash. C lets a plain \`char *\` point at it for historical reasons, so the compiler does not object, and the write fails at run time. Declaring such pointers \`const char *\` turns the mistake into a compile error. GCC's \`-Wwrite-strings\` enforces that for you.`,
    }),
    clab({
      title: 'Write: wait for a byte, but not for ever',
      prompt: `A loop that waits for hardware must be able to give up, or a disconnected cable hangs the device. Implement \`uart_getc_timeout\`:

- Poll the UART status register up to \`max_polls\` times.
- If \`RX_AVAIL\` (bit 1) is seen, read the byte from \`UART_DATA\`, store it in \`*out\` and return \`true\`.
- If the polls run out, return \`false\` and leave \`*out\` unchanged.

Access the status register through the \`const volatile\` pointer provided, so the compiler would reject an accidental write to it.`,
      starter: C`
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#define RX_AVAIL_BIT (1u << 1)

static const volatile uint32_t *const uart_status = (const volatile uint32_t *)0x40001004u;

static bool uart_getc_timeout(uint8_t *out, uint32_t max_polls)
{
    /* TODO */
    return false;
}

int main(void)
{
    UART_CTRL = 1u;

    for (int i = 0; i < 3; i++) {
        uint8_t c = '?';
        if (uart_getc_timeout(&c, 2000)) {
            printf("got %c\n", c);
        } else {
            printf("timeout (c=%c)\n", c);
        }
    }
    return 0;
}
`,
      solution: C`
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#define RX_AVAIL_BIT (1u << 1)

static const volatile uint32_t *const uart_status = (const volatile uint32_t *)0x40001004u;

static bool uart_getc_timeout(uint8_t *out, uint32_t max_polls)
{
    while (max_polls > 0) {
        if ((*uart_status & RX_AVAIL_BIT) != 0) {
            *out = (uint8_t)UART_DATA;
            return true;
        }
        max_polls--;
    }
    return false;
}

int main(void)
{
    UART_CTRL = 1u;

    for (int i = 0; i < 3; i++) {
        uint8_t c = '?';
        if (uart_getc_timeout(&c, 2000)) {
            printf("got %c\n", c);
        } else {
            printf("timeout (c=%c)\n", c);
        }
    }
    return 0;
}
`,
      tests: [
        { name: 'two bytes arrive, third wait times out', uartRx: 'AB', stdout: 'got A\ngot B\ntimeout (c=?)\n' },
        {
          name: 'nothing connected: every wait times out',
          uartRx: '',
          stdout: 'timeout (c=?)\ntimeout (c=?)\ntimeout (c=?)\n',
        },
      ],
      hints: [
        'A wait loop needs two ways out. What are they here, and which one may touch `*out`?',
        '`*uart_status` reads the register; test bit 1 with `& RX_AVAIL_BIT`. Count `max_polls` down inside a `while (max_polls > 0)` loop and return `true` from inside the loop as soon as a byte is available.',
        'Read `UART_DATA` exactly once per byte: each read pops the receive buffer.',
      ],
      explain: `Every pass of the loop dereferences a \`volatile\` pointer, so the status register is read afresh each time. That is the property the opening example lacked. A poll count is a crude timeout because its duration depends on CPU speed and optimisation level; production code compares against a hardware timer instead, but the structure is the same: every wait has an exit.`,
    }),
    {
      t: 'exercise',
      prompt:
        'For each declaration say where a typical MCU toolchain places the object (flash or RAM) and whether the compiler must reload it on every use: (a) `static const uint8_t font[96][5] = {…};` (b) `volatile uint32_t tick_ms;` (c) `static uint8_t rx_buf[64];` (d) `#define ID_REG (*(const volatile uint32_t *)0x40004000u)`',
      hints: [
        'Start with placement. `const` with an initialiser at file scope goes to read-only data. Anything writable goes to RAM.',
        'Now the reload question. Only `volatile` forces a reload on every use.',
        "A register is neither flash nor RAM. It's at whatever address the hardware decodes.",
      ],
      solution:
        "(a) Flash (`.rodata`). It isn't reloaded, and the compiler may even fold known entries into constants. (b) RAM (`.bss`, zero at start-up). It's reloaded on every use. (c) RAM (`.bss`). It isn't reloaded, so if an ISR fills it, the code that reads it needs the shared *indices* or flags to be volatile or otherwise synchronised. (d) Neither: it's a peripheral register at a fixed address. It's reloaded on every use, and writes are rejected at compile time.",
    },
    `## A harder case: the delay loop that disappears

A common bring-up trick is a busy-wait delay: \`for (uint32_t i = 0; i < 100000; i++) { }\`. What does the optimiser
make of it? At \`-O2\` the loop has no observable effect, so the compiler deletes it and the delay becomes zero.

Making \`i\` volatile forces each increment to go through memory, and that brings the delay back. But its length
still depends on the compiler, the optimisation level and the clock frequency, so you've only got a delay of some
unknown size.

Two things generalise from this. When timing matters, use a hardware timer, which counts real clock cycles regardless
of how the C was compiled. And when behaviour changes between \`-O0\` and \`-O2\`, the first two suspects are a missing
\`volatile\` and undefined behaviour.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Test the build you will ship',
      md: `Everything in this lesson shows up only in optimised code. A board that passed every bench test with a \`-O0\` debug
build can hang in a wait loop, or lose a delay it depended on, once the release build is flashed. If that delay was a
start-up wait that another part on the board needs before it is driven or configured (check its datasheet for such
timing), a vanished loop breaks that requirement on every power-up.

So run your bench tests on the exact optimisation level and image you will release, and measure every timing that
matters on the release build with a logic analyser or oscilloscope instead of trusting a counted loop. Keep the
previous known-good image ready to flash back while you do.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'C11 draft N1570 §6.7.3 (type qualifiers), §5.1.2.3 (program execution, the as-if rule)',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
        {
          title: 'GCC manual: when is a volatile object accessed?',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Volatiles.html',
        },
        {
          title: 'GCC manual: options that control optimization',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Optimize-Options.html',
        },
        {
          title: 'SEI CERT C: DCL22-C. Use volatile for data that cannot be cached',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/DCL22-C.+Use+volatile+for+data+that+cannot+be+cached',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A flag set in an ISR is polled by `while (!flag) {}` in `main`. It works at -O0 and hangs at -O2. What is the most likely cause?',
      kind: 'concept',
      choices: [
        {
          t: 'The flag is not volatile, so its read was hoisted out of the loop',
          ok: true,
          why: 'Nothing the compiler can see in the loop changes the flag. So it may hoist the read, which means doing it once before the loop and never again.',
        },
        {
          t: 'The optimiser removed the interrupt handler because nothing calls it',
          why: "A handler that's referenced from the vector table is kept. The handler does run, and it does set the flag.",
        },
        {
          t: '-O2 makes the loop so fast that the interrupt cannot occur',
          why: 'Interrupts are taken between instructions, however tight the loop is. Speeding the loop up does not shut them out.',
        },
        {
          t: 'Optimised code needs more stack, and the stack is too small',
          why: "Optimised code usually uses less stack. And a stack problem wouldn't produce a clean infinite loop at this exact spot.",
        },
      ],
    },
    {
      q: 'What does `volatile` guarantee about `counter++` where `counter` is a `volatile uint32_t` shared with an ISR?',
      kind: 'concept',
      choices: [
        {
          t: 'The load and the store both happen, but an interrupt can still come between them',
          ok: true,
          why: 'Volatile controls whether each access is performed. It has no say over whether a sequence of accesses stays together.',
        },
        {
          t: 'The increment is performed as one uninterruptible machine instruction',
          why: "Load-store architectures have no such instruction for memory, and the qualifier doesn't ask for one anyway.",
        },
        {
          t: 'Interrupts are disabled automatically for the duration of the statement',
          why: 'Nothing in the C language disables interrupts. If you want them off, you have to write explicit code for it.',
        },
        {
          t: 'The variable is placed in a protected memory region that an ISR cannot write while main uses it',
          why: 'A volatile variable lives in ordinary RAM, where any code can write it. The only thing that changes is how the compiler treats accesses to it.',
        },
      ],
    },
    {
      q: 'A 2 KiB lookup table is defined as `uint16_t lut[1024] = { … };` at file scope and is never modified. What is the cost compared with adding `const`?',
      kind: 'arch',
      choices: [
        {
          t: 'It uses 2 KiB of RAM as well as 2 KiB of flash, and is copied at start-up',
          ok: true,
          why: 'Writable initialised data lives in RAM, and its starting values come from an image in flash that the start-up code copies across before `main`. So you pay for the table twice.',
        },
        {
          t: 'None; the linker notices it is never written and moves it to flash',
          why: "Placement follows the qualifiers you declared. The toolchain doesn't try to prove that an object is never written through some pointer.",
        },
        {
          t: 'It uses 2 KiB of RAM but no flash, because the values are computed at start-up',
          why: "The initial values have to be stored somewhere non-volatile, or they'd be lost at power-off. Nothing computes them at start-up.",
        },
        {
          t: 'It is slower to read, because RAM is slower than flash',
          why: 'RAM access is at least as fast as flash on typical MCUs, so read speed is not where the cost lies.',
        },
      ],
    },
    {
      q: 'Which declaration best describes a read-only hardware status register?',
      kind: 'code',
      choices: [
        {
          t: '`const volatile uint32_t *status`',
          ok: true,
          why: 'It takes both qualifiers. The program may not write the register (`const`), and its value changes on its own, so every read must be performed (`volatile`).',
        },
        {
          t: '`const uint32_t *status`',
          why: 'This stops writes, but the compiler may assume the value never changes and reuse an old reading.',
        },
        {
          t: '`volatile uint32_t *const status`',
          why: 'Read it right to left: this makes the pointer itself constant, but it still permits writes to the register through it.',
        },
        {
          t: '`static uint32_t *status`',
          why: '`static` affects the linkage and lifetime of the pointer variable. It says nothing about how the register behaves.',
        },
      ],
    },
    {
      q: 'A developer "fixes" a sporadic crash by marking several unrelated local variables `volatile`. What is the best assessment?',
      kind: 'concept',
      choices: [
        {
          t: 'It changed the generated code and hid the real defect instead of fixing it',
          ok: true,
          why: "Volatile on locals changes stack layout and timing. A bug that responds to that hasn't been found. It has only been moved.",
        },
        {
          t: 'It is the correct fix; locals should be volatile in embedded code',
          why: "Locals that aren't shared with an ISR or accessed by hardware gain nothing from the qualifier. They only become slower.",
        },
        {
          t: 'It proves that the compiler has a bug in its optimiser',
          why: 'Compiler bugs exist, but they are rare. Sensitivity to optimisation is the classic signature of a defect in the program.',
        },
        {
          t: 'It has no effect at all, so the crash must have been fixed by something else',
          why: 'It does have an effect. Every access now goes through memory, and that changes layout and timing.',
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ lesson 8 */
const allocation: Lesson = {
  id: 'ec-static-vs-dynamic',
  title: 'Static allocation versus dynamic allocation',
  minutes: 55,
  summary:
    "You'll learn where each kind of variable lives and for how long, the several meanings of static, and why firmware prefers fixed buffers and pools to malloc.",
  skills: ['ec-storage-duration', 'ec-pool-allocator'],
  blocks: [
    `## Why firmware cares where memory comes from

Every C object has a **storage duration**, which says how long it exists. There are three kinds. A **static** object
exists for the whole run. An **automatic** object lives on the stack until its block ends. An **allocated** object comes
from the heap through \`malloc\` and lasts until \`free\`.

Why should you care which one you pick? Because the choice decides when you find out that you've run out of memory:
when the program is linked, or while it runs. A microcontroller has kilobytes of RAM and often runs unattended, so
firmware prefers the kinds whose size is known at build time.

Heap failures in particular can take a long time to appear. Picture a data logger that allocates a buffer with
\`malloc\` for each incoming message, sized to the message, and frees it after processing. It can pass every test and
still stop logging after about three weeks in the field. The units haven't crashed. \`malloc\` has started returning
\`NULL\`, although the total free memory is more than enough.

A PC program in that state can be restarted by its user. An installed device usually has nobody to restart it.

The cause is called fragmentation, and we'll get to it below. First we need to be clear about where C objects live.

## Three storage durations

Here are the three kinds side by side:

| Storage duration | Declared as | Lives | Located | Initial value |
|---|---|---|---|---|
| **Static** | at file scope, or with \`static\` inside a function | for the whole run of the program | \`.data\` / \`.bss\` in RAM at a fixed address chosen by the linker (\`.rodata\` in flash if \`const\`) | the initialiser, or zero |
| **Automatic** | inside a function, without \`static\` | until the enclosing block ends | the stack (or a CPU register) | **indeterminate** unless initialised |
| **Allocated** | obtained from \`malloc\` | until \`free\` is called | the heap | indeterminate (\`calloc\` zeroes) |

The row to remember is the first one. The size of all static objects is known when the program is linked: it's printed
in the map file and by the \`size\` tool. If they don't fit in RAM, **the build fails**, and you find out at your desk.

Stack and heap usage are different. They're decided at run time, and when they don't fit, the program fails in the
field.`,
    {
      t: 'figure',
      caption:
        "Bench-MCU's 64 KiB of SRAM, from its memory map: static data at the bottom, the heap growing up and the stack growing down towards it. The widths are illustrative.",
      svg: `<svg viewBox="0 0 680 210" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<text x="20" y="40">0x2000_0000</text>
<text x="660" y="40" text-anchor="end">0x2001_0000</text>
<rect x="20" y="56" width="90" height="50" fill="var(--surface)" stroke="currentColor" stroke-width="2"/>
<text x="65" y="86" text-anchor="middle">.data</text>
<rect x="110" y="56" width="120" height="50" fill="var(--surface)" stroke="currentColor" stroke-width="2"/>
<text x="170" y="86" text-anchor="middle">.bss</text>
<rect x="230" y="56" width="100" height="50" fill="var(--surface)" stroke="var(--link)" stroke-width="2"/>
<text x="280" y="86" text-anchor="middle">heap</text>
<rect x="520" y="56" width="140" height="50" fill="var(--surface)" stroke="var(--copper)" stroke-width="2"/>
<text x="590" y="86" text-anchor="middle">stack</text>
<rect x="330" y="56" width="190" height="50" fill="none" stroke="var(--line)" stroke-dasharray="6 4"/>
<text x="425" y="86" text-anchor="middle" fill="var(--muted)">free</text>
<text x="232" y="130">heap grows up →</text>
<text x="658" y="130" text-anchor="end">← stack grows down</text>
<path d="M20 150 H230" fill="none" stroke="currentColor"/>
<path d="M230 150 H660" fill="none" stroke="var(--warn)"/>
<text x="125" y="176" text-anchor="middle">size fixed at link time</text>
<text x="445" y="176" text-anchor="middle" fill="var(--warn)">size decided at run time</text>
<text x="445" y="198" text-anchor="middle" fill="var(--muted)">if they meet, nothing checks it by default</text>
</svg>`,
    },
    {
      t: 'widget',
      name: 'stack-heap',
      props: { program: 'nested' },
      caption: 'Step through a small program and watch static data and stack frames appear and disappear.',
    },
    `## The meanings of static

The table used "static" for a storage duration, but the keyword \`static\` is confusing, because it does two unrelated
jobs depending on where it appears.

- **On a variable inside a function** it means static storage duration. The variable keeps its value between calls and exists for the whole program, but its name is visible only inside the function.
- **On a variable or function at file scope** it means **internal linkage**: the name is private to this \`.c\` file. Another file can define its own \`static\` function of the same name without conflict, and can't call yours. This is C's module-level \`private\`.

\`extern\` is the opposite of the second meaning. It's a declaration that says "this object is defined in some other
file". The next example uses \`static\` in both of its senses:`,
    code(
      C`
#include <stdint.h>
#include <stdio.h>

static uint32_t error_count;           /* file scope + static: private to this file */

static uint32_t next_sequence(void)    /* private function                          */
{
    static uint32_t seq = 100;         /* initialised once, before main             */
    uint32_t scratch = 0;              /* created afresh on every call              */
    scratch++;
    seq++;
    return seq + scratch - 1;
}

int main(void)
{
    uint32_t a = next_sequence();
    uint32_t b = next_sequence();
    uint32_t c = next_sequence();
    printf("%u %u %u errors=%u\n", (unsigned)a, (unsigned)b, (unsigned)c, (unsigned)error_count);
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'It prints "101 102 103 errors=0". The sequence number goes up by one per call because seq survives between calls and scratch does not.',
        explain: [
          {
            lines: '4',
            md: 'This variable lives in `.bss`, so the start-up code zeroes it before `main`. Because of the `static`, no other source file can name it.',
          },
          {
            lines: '8',
            md: "This is one object at a fixed RAM address, shared by every call. The initialiser is applied once, as part of the `.data` copy at start-up. It isn't applied again each time the function runs.",
          },
          {
            lines: '9',
            md: 'This is a stack slot (or a register) that exists only during the call. Without the `= 0` it would contain leftovers.',
          },
        ],
      },
    ),
    {
      t: 'check',
      questions: [
        {
          q: 'What does this program print?',
          code: `#include <stdio.h>

static int tally(void)
{
    static int calls = 0;
    int local = 0;
    calls++;
    local++;
    return calls * 10 + local;
}

int main(void)
{
    int a = tally(), b = tally(), c = tally();
    printf("%d %d %d\\n", a, b, c);
    return 0;
}`,
          lang: 'c',
          kind: 'code',
          choices: [
            {
              t: '11 21 31',
              ok: true,
              why: '`calls` has static storage, so it is 1, 2 and 3 on the three calls. `local` is automatic and starts at 0 on every call, so it is always 1 when it is returned.',
            },
            {
              t: '11 22 33',
              why: 'That treats `local` as if it kept its value too. Without `static` it is created afresh and set to 0 on each call.',
            },
            {
              t: '11 11 11',
              why: 'That treats the initialiser of `calls` as if it ran on every call. A static local is initialised once, before `main`, and then keeps its value.',
            },
            {
              t: '10 20 30',
              why: 'That misses the increment of `local`. It starts at 0 on each call and is incremented to 1 before the return.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'warn',
      title: 'A static local makes a function non-reentrant',
      md: `A function is **reentrant** if it can safely be entered again before an earlier call has finished. A static local
breaks that, because all callers share the one object.

So if the function can be entered again before it has finished (from an interrupt handler, from another task, or by
being called twice before the first result is used), the calls interfere. The debug lab below shows the last of those
cases, and the interrupt lesson shows the first.`,
    },
    `## Why malloc is avoided in firmware

That leaves the third storage duration. \`malloc\` and \`free\` are available on most MCU toolchains, so nothing stops
you using them. But coding standards for dependable systems restrict or ban them after initialisation (MISRA C has
rules to that effect), for three reasons.

**Fragmentation.** The heap is one region of RAM that the allocator carves into blocks. After a history of allocations
and frees of different sizes, the free space is scattered in pieces. A request fails when no *single* piece is big
enough, however much is free in total. That's what happened to the data logger at the start.

A desktop has gigabytes and virtual memory to hide this. An MCU has kilobytes and no memory management unit to move
things around.`,
    {
      t: 'ascii',
      caption:
        'This is a 64-byte heap after a mixed history of allocations and frees. 28 bytes are free in total, but the largest free block is 12 bytes, so malloc(16) returns NULL.',
      text: `address  0        16       24      36      44     52      64
         |  used  | free 8 | used  | free 8| used | free 12|
         +--------+--------+-------+-------+------+--------+
                    ^                ^               ^
                    +--- 8 + 8 + 12 = 28 bytes free, largest block 12 ---+`,
    },
    {
      t: 'widget',
      name: 'stack-heap',
      props: { program: 'fragmentation' },
      caption:
        'Step through a sequence of malloc and free calls until a request fails even though there is memory still free.',
    },
    {
      t: 'check',
      questions: [
        {
          q: "The 64-byte heap in the diagram above has free blocks of 8, 8 and 12 bytes. Ignoring the allocator's own bookkeeping, which request can still succeed?",
          kind: 'arch',
          choices: [
            {
              t: '`malloc(12)`',
              ok: true,
              why: 'The free block from 52 to 64 is exactly 12 bytes long, so this request fits in one piece.',
            },
            {
              t: '`malloc(16)`',
              why: 'The two 8-byte blocks add up to 16, but they are separated by a used block. A request has to fit in one contiguous piece.',
            },
            {
              t: '`malloc(20)`',
              why: 'An 8-byte and the 12-byte block together would be enough, but they are not next to each other, and the allocator cannot join them.',
            },
            {
              t: '`malloc(28)`',
              why: '28 bytes is the total free, spread over three pieces. The total says nothing about whether one piece is large enough.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Finding a slow failure before the field does',
      md: `A heap that fragments, or a leak of a few bytes an hour, passes a short bench test and fails weeks later on a device
nobody is watching. Before you ship firmware that allocates at run time, or roll out a change to how it allocates,
run it on a few bench units under realistic traffic for days, and log the free heap and the largest free block as it
runs. A largest free block that keeps shrinking is the warning, long before \`malloc\` returns \`NULL\`. Then roll the
change out to a small group of devices first.`,
    },
    `**Failure handling.** \`malloc\` can return \`NULL\` at any call, so every call site needs an answer to "and then
what?". In a control loop there's rarely a good one. A design that can't run out of memory is easier to make correct
than one that must recover from running out at an arbitrary point.

**Determinism.** The time \`malloc\` takes depends on the state of the free list, so its worst case is hard to bound.
That's unacceptable inside an interrupt handler or a hard real-time loop. Standard allocators are also not safe to
call from an ISR.

Leaks and use-after-free complete the picture. With no operating system to reclaim memory, a leak of 16 bytes per hour
is a field failure with a countdown.

## What firmware does instead

If not \`malloc\`, then what? Firmware has four standard answers:

- **Static buffers sized for the worst case.** \`static uint8_t rx_buf[256];\` can't fail, costs nothing at run time, and appears in the map file.
- **Fixed-block pools.** When objects really do come and go (network packets, queued messages), reserve an array of *N* identical blocks and hand them out. Every block is the same size, so fragmentation is impossible, allocation takes bounded time, and "out of blocks" is a clearly defined, testable condition. Most RTOSes (real-time operating systems) provide this.
- **Allocate once at start-up, never free.** If you use \`malloc\` only during initialisation, you get run-time flexibility without fragmentation.
- **The stack**, for small short-lived data. Keep large arrays off it, because stacks on MCUs are often 1 to 4 KiB.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Choosing where a buffer lives',
      md: `- If the size is known at build time and the buffer is needed for the whole run → **static**.
- If it's small, needed only during one function call, and the function isn't deeply nested → **automatic** (stack).
- If you have many same-sized objects with overlapping lifetimes → **pool**.
- If sizes really are unknown until run time *and* the system can tolerate allocation failure → heap, with every result checked. This is rare in small firmware. Environments such as ESP-IDF, which run a full RTOS with a managed heap, use dynamic allocation routinely, and provide tools to monitor it.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A firmware-update parser needs a 1 536-byte buffer while an update is being received, in a function three calls deep. The stack is 2 KiB, and an update can arrive after weeks of uptime. Where should the buffer live?',
          kind: 'arch',
          choices: [
            {
              t: 'A static array, counted by the linker',
              ok: true,
              why: 'The linker includes it in the RAM total on every build, so if it does not fit, you find out at your desk. It cannot fail at run time and costs nothing to set up.',
            },
            {
              t: 'A local array in the parser function',
              why: "1 536 bytes is three quarters of a 2 KiB stack before the callers' frames and any interrupt handler are counted. An overflow would corrupt memory without any error.",
            },
            {
              t: 'A `malloc` when the update starts, freed at the end',
              why: 'After weeks of other allocations the heap may have no single free piece of 1 536 bytes. The update would then fail at run time, when you most need it to work.',
            },
            {
              t: 'A local array in `main`, passed down by pointer',
              why: 'It is still on the stack, and now it stays there for the whole run, taking the same share of the stack away from every other function.',
            },
          ],
        },
      ],
    },
    {
      t: 'predict',
      q: 'What is wrong with this function?',
      code: C`
const char *device_name(uint8_t id)
{
    char name[12];
    name[0] = 'D'; name[1] = (char)('0' + id); name[2] = 0;
    return name;
}`,
      choices: [
        {
          t: 'It returns the address of an automatic array that no longer exists',
          ok: true,
          why: '`name` is automatic, so it stops existing when the function returns. The caller receives a pointer into a dead stack frame, and the next function call reuses those bytes.',
        },
        {
          t: 'A function cannot return a pointer to `char`, only an integer value',
          why: 'Returning pointers is normal in C. The question to ask about any returned pointer is how long the thing it points at lives.',
        },
        {
          t: 'The array is too small for the string it has to hold',
          why: "Count the writes: three bytes go into an array of twelve. Size isn't the problem here.",
        },
        {
          t: 'Nothing; the string is copied to the caller when the function returns',
          why: 'Only the 4-byte address is returned. C never copies an array on return.',
        },
      ],
      reveal:
        'GCC warns about this ("function returns address of local variable"). There are two fixes: a buffer supplied by the caller, or a static buffer, which comes with the reentrancy caveat above.',
    },
    clab({
      title: 'Debug: two labels, one buffer',
      prompt: `\`format_id\` builds a label such as \`ID-BEEF\` and returns it. \`main\` formats two IDs and prints both. The output should be:

\`ID-BEEF ID-0042\`

Run it and observe. The function returns a pointer to a local array. Making that array \`static\` is the usual first idea: try it, and work out why the output is still wrong. Then change the interface so that the **caller** provides the buffer and its size.`,
      starter: C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static const char HEX[] = "0123456789ABCDEF";

static const char *format_id(uint16_t id)
{
    char buf[8];
    buf[0] = 'I';
    buf[1] = 'D';
    buf[2] = '-';
    buf[3] = HEX[(id >> 12) & 0xF];
    buf[4] = HEX[(id >> 8) & 0xF];
    buf[5] = HEX[(id >> 4) & 0xF];
    buf[6] = HEX[id & 0xF];
    buf[7] = 0;
    return buf;
}

int main(void)
{
    const char *a = format_id(0xBEEF);
    const char *b = format_id(0x0042);
    printf("%s %s\n", a, b);
    return 0;
}
`,
      solution: C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static const char HEX[] = "0123456789ABCDEF";

static void format_id(uint16_t id, char *out, size_t out_size)
{
    if (out == NULL || out_size < 8) {
        if (out != NULL && out_size > 0) {
            out[0] = 0;
        }
        return;
    }
    out[0] = 'I';
    out[1] = 'D';
    out[2] = '-';
    out[3] = HEX[(id >> 12) & 0xF];
    out[4] = HEX[(id >> 8) & 0xF];
    out[5] = HEX[(id >> 4) & 0xF];
    out[6] = HEX[id & 0xF];
    out[7] = 0;
}

int main(void)
{
    char a[8];
    char b[8];
    format_id(0xBEEF, a, sizeof(a));
    format_id(0x0042, b, sizeof(b));
    printf("%s %s\n", a, b);
    return 0;
}
`,
      tests: [{ name: 'both labels survive', stdout: 'ID-BEEF ID-0042\n' }],
      hints: [
        'For each of the two pointers in `main`, name the object it points at and say when that object stops existing. Then ask the same question for the `static` version: how many buffers are there?',
        'With the local array, both pointers refer to a released stack frame. With `static char buf[8]` the storage survives, but there is only one buffer: `a` and `b` are the same address, so both print the last ID.',
        'Change the signature to `void format_id(uint16_t id, char *out, size_t out_size)`, give `main` two arrays, and pass `sizeof` of each.',
      ],
      explain: `Three designs, three lifetimes. Automatic: the result is dead on return. Static: the result is overwritten by the next call (and by an interrupt handler that calls the same function). Caller-supplied: each caller owns its storage and decides how long it lives. Passing the size alongside the pointer lets the function refuse a buffer that is too small. This is the standard shape of an embedded formatting or driver API.`,
    }),
    clab({
      title: 'Write: a fixed-block pool allocator',
      prompt: `Implement a pool of \`POOL_BLOCKS\` blocks of \`BLOCK_SIZE\` bytes each, backed by one static array.

- \`pool_alloc()\` returns a pointer to the lowest-numbered free block and marks it used, or returns \`NULL\` when every block is in use.
- \`pool_free(p)\` returns \`true\` and marks the block free if \`p\` is the start of a block that is currently in use. It returns \`false\` for \`NULL\`, a pointer outside the pool, a pointer into the middle of a block, or a block that is already free.

\`main\` exercises exhaustion, reuse, a pointer into the middle of a block, a pointer to a different buffer and a double free, and finally checks that the data the owners wrote into blocks 0 and 3 is still there.`,
      starter: C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define POOL_BLOCKS 4
#define BLOCK_SIZE  16

static bool    pool_used[POOL_BLOCKS];
static uint8_t pool_mem[POOL_BLOCKS * BLOCK_SIZE];
static uint8_t other_buf[BLOCK_SIZE];        /* some other module's buffer: not part of the pool */

static void *pool_alloc(void)
{
    /* TODO */
    return NULL;
}

static bool pool_free(void *p)
{
    /* TODO */
    return false;
}

static int block_index(void *p)
{
    if (p == NULL) {
        return -1;
    }
    return (int)(((uint8_t *)p - pool_mem) / BLOCK_SIZE);
}

int main(void)
{
    void *b[5];
    for (int i = 0; i < 5; i++) {
        b[i] = pool_alloc();
        printf("alloc -> %d\n", block_index(b[i]));
        if (b[i] != NULL) {
            memset(b[i], 0xA0 + i, BLOCK_SIZE);      /* the owner uses its whole block */
        }
    }

    printf("free block 1: %d\n", pool_free(b[1]));
    printf("alloc -> %d\n", block_index(pool_alloc()));

    printf("free middle of block: %d\n", pool_free(pool_mem + 3));
    printf("free a buffer outside the pool: %d\n", pool_free(other_buf));
    printf("free NULL: %d\n", pool_free(NULL));

    printf("free block 2: %d\n", pool_free(b[2]));
    printf("free block 2 again: %d\n", pool_free(b[2]));

    printf("block contents: %02X %02X %02X %02X\n", pool_mem[0], pool_mem[BLOCK_SIZE - 1],
           pool_mem[3 * BLOCK_SIZE], pool_mem[4 * BLOCK_SIZE - 1]);
    return 0;
}
`,
      solution: C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define POOL_BLOCKS 4
#define BLOCK_SIZE  16

static bool    pool_used[POOL_BLOCKS];
static uint8_t pool_mem[POOL_BLOCKS * BLOCK_SIZE];
static uint8_t other_buf[BLOCK_SIZE];        /* some other module's buffer: not part of the pool */

static void *pool_alloc(void)
{
    for (int i = 0; i < POOL_BLOCKS; i++) {
        if (!pool_used[i]) {
            pool_used[i] = true;
            return &pool_mem[i * BLOCK_SIZE];
        }
    }
    return NULL;
}

static bool pool_free(void *p)
{
    uint8_t *q = (uint8_t *)p;
    if (q == NULL || q < pool_mem || q >= pool_mem + POOL_BLOCKS * BLOCK_SIZE) {
        return false;
    }
    uint32_t offset = (uint32_t)(q - pool_mem);
    if (offset % BLOCK_SIZE != 0) {
        return false;
    }
    uint32_t index = offset / BLOCK_SIZE;
    if (!pool_used[index]) {
        return false;
    }
    pool_used[index] = false;
    return true;
}

static int block_index(void *p)
{
    if (p == NULL) {
        return -1;
    }
    return (int)(((uint8_t *)p - pool_mem) / BLOCK_SIZE);
}

int main(void)
{
    void *b[5];
    for (int i = 0; i < 5; i++) {
        b[i] = pool_alloc();
        printf("alloc -> %d\n", block_index(b[i]));
        if (b[i] != NULL) {
            memset(b[i], 0xA0 + i, BLOCK_SIZE);      /* the owner uses its whole block */
        }
    }

    printf("free block 1: %d\n", pool_free(b[1]));
    printf("alloc -> %d\n", block_index(pool_alloc()));

    printf("free middle of block: %d\n", pool_free(pool_mem + 3));
    printf("free a buffer outside the pool: %d\n", pool_free(other_buf));
    printf("free NULL: %d\n", pool_free(NULL));

    printf("free block 2: %d\n", pool_free(b[2]));
    printf("free block 2 again: %d\n", pool_free(b[2]));

    printf("block contents: %02X %02X %02X %02X\n", pool_mem[0], pool_mem[BLOCK_SIZE - 1],
           pool_mem[3 * BLOCK_SIZE], pool_mem[4 * BLOCK_SIZE - 1]);
    return 0;
}
`,
      tests: [
        {
          name: 'exhaustion, reuse and invalid frees',
          stdout:
            'alloc -> 0\nalloc -> 1\nalloc -> 2\nalloc -> 3\nalloc -> -1\nfree block 1: 1\nalloc -> 1\nfree middle of block: 0\nfree a buffer outside the pool: 0\nfree NULL: 0\nfree block 2: 1\nfree block 2 again: 0\nblock contents: A0 A0 A3 A3\n',
        },
      ],
      hints: [
        'Block *i* starts how many bytes into `pool_mem`? Going the other way: given a pointer, how do you get its byte offset, and which two properties must that offset have before you may use it as an index into `pool_used`?',
        '`pool_alloc`: scan `pool_used` for the first `false`, set it to `true`, and return `&pool_mem[i * BLOCK_SIZE]`.',
        '`pool_free`: convert to `uint8_t *`, reject NULL and anything below `pool_mem` or at/after `pool_mem + POOL_BLOCKS * BLOCK_SIZE`. The byte offset `q - pool_mem` must be a multiple of `BLOCK_SIZE`. Offset divided by `BLOCK_SIZE` is the block index; reject it if `pool_used[index]` is already false.',
      ],
      explain: `Because every block has the same size, any free block satisfies any request: the pool cannot fragment. Allocation is at most \`POOL_BLOCKS\` steps, so its worst-case time is known. Exhaustion is an explicit \`NULL\` that the design can plan for ("drop the packet and count it"). The validation in \`pool_free\` turns a double free or a stray pointer, which would silently corrupt a general-purpose heap, into a detectable error. Without the range check, \`pool_free(other_buf)\` computes index 4 and reads \`pool_used[4]\`, which is not a flag at all but the first data byte of block 0; it then "frees" it by writing a zero there, which is why the last line of the test prints the block contents. One point of strict C: comparing pointers into *different* objects with \`<\` is formally undefined (C11 §6.5.8), although it works on every flat-address MCU; code that must be strictly conforming converts both to \`uintptr_t\` first and compares the integers. If a pool is used from both an ISR and the main loop, the scan-and-mark must be protected by a critical section.`,
    }),
    {
      t: 'exercise',
      prompt:
        'An MCU has 8 KiB of RAM. The map file shows `.data` 300 bytes and `.bss` 5 200 bytes. The stack is given 1 024 bytes. A function called from `main` declares `uint8_t frame[2048];` as a local. How many bytes of RAM remain for the heap, and what happens when that function is called?',
      hints: [
        '8 KiB is 8 192 bytes. From that, subtract the static sections and the stack reservation.',
        "The local array is automatic. That means it's taken from the stack, and it doesn't come out of the remaining space.",
        'For the second half of the question, compare the size of the array with the size of the stack.',
      ],
      solution:
        '8 192 − 300 − 5 200 − 1 024 = 1 668 bytes remain for a heap. Now the call. It needs 2 048 bytes of stack for `frame` alone, which is twice what the stack has. So the stack pointer moves down past the end of the stack region, and the function writes over whatever lies below it (heap or `.bss`, depending on the linker script). Nothing checks this by default, so what you get is corrupted variables and no error message. The array should be static, or the frame should be processed in smaller pieces.',
      answer: { type: 'number', value: 1668, tol: 0, unit: 'bytes' },
    },
    {
      t: 'worked',
      title: 'Checking that a call chain fits in its stack',
      problem: `A device has a 1 024-byte stack. Its deepest call chain is \`main\` → \`parse_frame\` → \`decode\` → \`log_line\`, and
the stack-usage report (GCC's \`-fstack-usage\`, from the Firmware Engineering section) gives frames of 64, 300 (which
includes a 256-byte local buffer), 96 and 48 bytes. An interrupt handler that can run at any moment uses up to 120
bytes of the same stack. A colleague now wants to add a \`char line[512];\` local to \`log_line\` for formatting. Does
the chain fit before and after the change, and what should you do?`,
      steps: [
        {
          ask: 'What is the worst case today?',
          md: 'Add the deepest chain and the handler, because the interrupt can arrive while `log_line` is running: 64 + 300 + 96 + 48 + 120 = 628 bytes. That leaves 1 024 − 628 = 396 bytes of margin.',
        },
        {
          ask: 'What does the new local do to that total?',
          md: '`log_line` grows from 48 to 48 + 512 = 560 bytes. The worst case becomes 64 + 300 + 96 + 560 + 120 = 1 140 bytes, which is 116 bytes more than the stack has. Nothing reports it: the deepest call writes into whatever lies below the stack.',
        },
        {
          ask: 'Where can the 512 bytes go instead?',
          md: 'Make the buffer `static char line[512];`. It moves to `.bss`, where the linker counts it on every build, and the stack total goes back to 628 bytes. The cost is reentrancy: the warning above applies, so check that `log_line` is never called from the interrupt handler or from a second task.',
        },
        {
          ask: 'How do you confirm the margin on hardware?',
          md: 'Measure the stack high-water mark on a bench unit while you drive the deepest path, as the RTOS section does for task stacks, and compare it with the 628 bytes you calculated. If the measurement is higher, a path is missing from your sum.',
        },
      ],
      takeaway:
        'A stack budget is the deepest call chain plus the worst interrupt usage, checked against the reservation every time a large local is added. Large buffers belong in static storage, where the build counts them.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Leave stack margin, and recheck it after every change',
      md: `A stack overflow on a board gives no error message. It corrupts whatever lies next to the stack, and the device fails
somewhere unrelated, often only on the rare path that goes deepest. Keep a margin between the measured high-water mark
and the reservation, rerun the stack-usage report whenever a function gains a large local, and drive the deepest path
(including interrupts) on a bench unit before the change goes anywhere near a device in use.`,
    },
    `## A harder case: budgeting memory before writing code

Let's put the argument to work on a design. A sensor node has 16 KiB of RAM and must hold four things: a 512-byte UART
receive buffer, a queue of up to 8 outgoing packets of at most 128 bytes, a 1 KiB TLS-style crypto work area, and two
task stacks.

With static allocation you can add these up at design time: 512 + 8 × 128 + 1 024 = 2 560 bytes, plus the stacks. The
linker then confirms the total on every build.

With a heap you'd have a different job. You'd have to show that no order of packet arrivals and departures can
fragment it, and that's much harder to argue and to test.

This is the engineering argument for static allocation and pools: they move a question from "what happens at run time"
to "does it link".`,
    {
      t: 'worked',
      title: 'Sizing a packet pool',
      problem: `A radio driver handles packets of this type. At most 4 packets wait in the transmit queue, 1 is being built by the
application and 1 is being sent, all at the same time. Size a pool for the worst case, on a 32-bit MCU, and decide what
happens when it runs out.`,
      code: `typedef struct {
    uint16_t len;
    uint8_t  type;
    uint8_t  flags;
    uint8_t  data[128];
} packet_t;`,
      lang: 'c',
      steps: [
        {
          ask: 'How big is one packet_t?',
          md: '`len` at 0 to 1, `type` at 2, `flags` at 3, `data` at 4 to 131. Every field is already aligned, and 132 is a multiple of the struct\'s alignment (2), so `sizeof(packet_t)` is 132 with no padding. Pin it with `_Static_assert(sizeof(packet_t) == 132, "packet size");`.',
        },
        {
          ask: 'How many blocks does the pool need?',
          md: 'The most that can be alive at once: 4 queued + 1 being built + 1 being sent = 6 blocks.',
        },
        {
          ask: 'How much RAM does that reserve?',
          md: '6 × 132 = 792 bytes for the blocks, plus 6 bytes for a `bool` "in use" flag per block: 798 bytes, all in `.bss`, so the linker counts it on every build.',
        },
        {
          ask: 'What should the code do when pool_alloc returns NULL?',
          md: 'With 6 blocks that can only happen if the worst case was wrong, so it has to be a defined, visible event: drop the new packet, count the drop, and let the application see the counter. A rising drop count tells you to revisit the 6. With a general heap, the same overload would surface as a `malloc` failure at a less predictable place.',
        },
      ],
      takeaway:
        'Size a pool from the largest number of objects that can be alive at once, times the real `sizeof`, and give "pool empty" a planned response. The total is fixed at build time and visible in the map file.',
    },
    {
      t: 'refs',
      items: [
        {
          title:
            'C11 draft N1570 §6.2.4 (storage durations of objects), §6.2.2 (linkages of identifiers), §7.22.3 (memory management functions)',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
        {
          title:
            'SEI CERT C: MEM30-C, MEM31-C, MEM34-C (memory management rules) and DCL30-C (declare objects with appropriate storage durations)',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
        },
        {
          title: 'GNU ld manual: linker map files and section placement',
          url: 'https://sourceware.org/binutils/docs/ld/',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'What does `static` mean on a function defined at file scope?',
      kind: 'concept',
      choices: [
        {
          t: "The function's name is visible only within that source file",
          ok: true,
          why: "This is internal linkage. The linker doesn't export the symbol, so other files can't call it or clash with it.",
        },
        {
          t: "The function's local variables keep their values between calls",
          why: "For that you'd need `static` on each local variable. On the function itself the keyword does a different job and leaves the locals as they were.",
        },
        {
          t: 'The function is placed in RAM instead of flash',
          why: "Where code is placed is decided by sections and the linker script. This keyword doesn't come into it.",
        },
        {
          t: 'The function cannot be interrupted',
          why: 'No C keyword influences interrupt masking. Interrupts are controlled by the hardware and by explicit code.',
        },
      ],
    },
    {
      q: 'A heap has 600 bytes free in total and `malloc(256)` returns NULL. What is the most likely reason?',
      kind: 'arch',
      choices: [
        {
          t: 'The free memory is split into pieces, none of them 256 bytes long',
          ok: true,
          why: 'An allocation needs one contiguous block. Fragmentation leaves you with plenty of space in total and no single piece you can use.',
        },
        {
          t: '`malloc` can only hand out blocks whose size is a power of two',
          why: "Some allocators do round sizes up, but 256 is already a power of two. And rounding doesn't explain a failure with 600 bytes free.",
        },
        {
          t: "The heap's bookkeeping is corrupted, which always shows up as NULL",
          why: 'Corruption is possible, but it shows up as crashes or wild behaviour. A clean NULL with free space remaining has a much more ordinary explanation.',
        },
        {
          t: 'The stack has overflowed into the heap and used the space',
          why: "A stack overflow corrupts memory. It doesn't make the allocator report failure in an orderly way.",
        },
      ],
    },
    {
      q: 'Why does a fixed-block pool not suffer from fragmentation?',
      kind: 'concept',
      choices: [
        {
          t: 'All blocks are the same size, so any free block fits any request',
          ok: true,
          why: "Fragmentation is the problem of free pieces being the wrong size. When there's only one size, there is no wrong size.",
        },
        {
          t: 'It compacts memory after every free, moving live blocks together',
          why: "Compaction would mean moving live objects and updating every pointer to them. A C allocator can't do that, because it doesn't know where those pointers are.",
        },
        {
          t: 'It never returns memory, so no holes can appear between blocks',
          why: "Blocks are returned to the pool and reused. That's the point of choosing a pool over allocate-once.",
        },
        {
          t: 'It takes its blocks from the stack instead of the heap, which cannot fragment',
          why: 'A pool is normally a static array. Its blocks have to outlive any single function call, which stack memory does not.',
        },
      ],
    },
    {
      q: 'What value does an uninitialised local `uint32_t total;` hold when a function starts?',
      kind: 'code',
      choices: [
        {
          t: 'Whatever earlier code left in that stack slot or register',
          ok: true,
          why: "Automatic variables aren't initialised for you. Reading one before you assign it is undefined behaviour.",
        },
        {
          t: '0, because C sets every variable to zero when it is created',
          why: 'Zero initialisation applies to static storage only (`.bss`). The stack is reused from call to call without being cleared.',
        },
        {
          t: '0xFFFFFFFF, because unused memory reads as erased',
          why: 'That pattern belongs to erased flash. RAM holds whatever was last written there.',
        },
        {
          t: 'None: the compiler refuses to compile any use of it',
          why: 'At most the compiler warns (`-Wuninitialized`), and only when it can see the path. The code still builds.',
        },
      ],
    },
    {
      q: 'A function keeps its result in a `static char buf[32]` and returns `buf`. Which use is broken?',
      code: 'printf("%s %s\\n", to_hex(a), to_hex(b));',
      kind: 'code',
      choices: [
        {
          t: 'This one: both arguments are the same pointer, so one text is printed twice',
          ok: true,
          why: 'Both calls finish before `printf` runs. By then the second call has overwritten the single shared buffer, so both arguments point at the same text.',
        },
        {
          t: 'None; static storage makes each returned result permanent',
          why: 'The storage is permanent. Its contents are not: every call replaces them.',
        },
        {
          t: 'It fails only when `a` equals `b`, because only then is the buffer written twice',
          why: 'The buffer is written twice whatever the inputs are. With equal inputs the output would happen to look right, so that is the one case where you would not notice.',
        },
        {
          t: 'It leaks 32 bytes of memory on every call',
          why: 'A static buffer is allocated once, by the linker. Nothing is allocated per call, so nothing can leak.',
        },
      ],
    },
  ],
};

export default [registers, structs, volatileConst, allocation];
