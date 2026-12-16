// Embedded C, part A: the language model, pointers, pointer arithmetic, bitwise operators.
import { C, clab, code } from './util.ts';
import { insertLab } from './labs-extra.ts';
import type { Lesson } from '../../core/types.ts';

/* ------------------------------------------------------------------ lesson 1 */
const cModel: Lesson = {
  id: 'ec-c-model',
  title: 'C for people who already program',
  minutes: 60,
  summary: `You already program, so this lesson covers what's different in C: what the compiler does with your source, how wide each type really is, and the conversion rules that change your numbers without telling you.`,
  skills: ['ec-fixed-width', 'ec-predict-conversions', 'ec-split-header-source'],
  blocks: [
    `## Why C surprises people who already program

If you've written Python, JavaScript or Java, most C syntax will look familiar. What's different is how close C sits to
the machine. A variable is a fixed number of bytes at a fixed place. An operator is a handful of instructions. The rules
for mixing types were designed around what a CPU register can do.

Managed languages hide these details from you. In C they decide what your program does, so code written with
managed-language habits compiles and then misbehaves. Here's an example. This loop is meant to send 300 calibration
pulses:`,
    code(
      C`
#include <stdint.h>

void send_pulses(void)
{
    for (uint8_t i = 0; i < 300; i++) {
        pulse();
    }
}
`,
      'pseudo',
      { caption: 'It compiles. It never returns.' },
    ),
    `Why does it never return? In Python an integer grows as needed. In C a \`uint8_t\` is exactly eight bits of storage,
so it can hold 0 to 255 and nothing else. That means \`i < 300\` is true for every value \`i\` can ever have. After 255
the increment wraps round to 0 and the loop carries on.

GCC will warn you about it (\`comparison is always true due to limited range of data type\`), but only if warnings are
switched on and somebody reads them.

In this lesson we'll go through the parts of the C model that differ most from managed languages: how source becomes
machine code, how wide each type is, the conversion rules applied before arithmetic, and the preprocessor.

## From source text to bytes in flash

A C program isn't run by an interpreter, and there's no runtime that loads modules for you. Your source is
**translated ahead of time**, before the program ever runs, in separate steps. It helps to know the steps because each
one has its own kind of error message, and the message tells you which step failed:

| Step | Input → output | What it does | Typical error |
|---|---|---|---|
| Preprocess | \`.c\` + \`.h\` → one translation unit | Pastes in every \`#include\`, expands every \`#define\`, removes \`#if\` branches. Pure text substitution. | \`No such file or directory\` |
| Compile | translation unit → \`.o\` object file | Checks types, generates machine code for *this file only*. A call to a function in another file is left as a named hole. | \`implicit declaration of function\` |
| Link | all \`.o\` files → \`.elf\` | Fills the holes with addresses and places code and data at the addresses the linker script names. | \`undefined reference to\` |
| Convert, flash | \`.elf\` → \`.bin\`/\`.hex\` → chip | Copies the bytes into flash. | (not covered here) |

A **translation unit** is what the preprocessor hands to the compiler: one \`.c\` file with all its headers pasted in.

The consequence that matters most is that **the compiler sees one \`.c\` file at a time**. It doesn't look into your
other source files to find out what \`uart_putc\` is. It only knows what has been *declared* earlier in the same
translation unit. That's the whole reason header files exist.

### Declaring a name versus defining it

So there are two different things you can say about a function or variable:

- A **declaration** tells the compiler a name and its type: \`void uart_putc(char c);\`. It reserves nothing.
- A **definition** creates the thing: the function body, or the storage for a variable.

A header (\`uart.h\`) carries declarations, so any file can \`#include\` it and call the functions. Exactly one source
file (\`uart.c\`) carries the definitions.

If you break that rule in either direction, the linker tells you. No definition gives \`undefined reference\`. Two
definitions give \`multiple definition\`.`,
    {
      t: 'ascii',
      caption:
        'A module split across two files. When main.c is compiled, the compiler never looks at uart.c. All it sees is the declarations in uart.h.',
      text: `uart.h   (declarations: the interface)        uart.c   (definitions: the implementation)
---------------------------------------       ----------------------------------------
#ifndef UART_H                                #include "uart.h"
#define UART_H
#include <stdint.h>                           static uint32_t tx_count;   /* private   */

void uart_init(uint32_t baud);                void uart_init(uint32_t baud) { ... }
void uart_putc(char c);                       void uart_putc(char c)        { ... }

#endif

main.c:   #include "uart.h"   ...   uart_putc('A');
          compile main.c -> main.o  (hole: uart_putc)
          compile uart.c -> uart.o  (provides: uart_init, uart_putc)
          link main.o + uart.o -> firmware.elf`,
    },
    {
      t: 'check',
      questions: [
        {
          q: '`config.h` has an include guard and contains the line `int16_t gain = 0;`. Both `main.c` and `adc.c` include it. What happens when you build the program?',
          kind: 'concept',
          choices: [
            {
              t: 'The linker reports a multiple definition of `gain`',
              ok: true,
              why: 'The line is a definition, so each translation unit that includes the header creates its own `gain`. Both object files then provide the symbol, and the linker finds two. The usual fix is `extern int16_t gain;` in the header and the definition in exactly one `.c` file.',
            },
            {
              t: 'It builds, because the guard stops the second copy',
              why: 'An include guard works inside one translation unit only. Each `.c` file is preprocessed separately, so each one gets its own copy of the line.',
            },
            {
              t: 'The compiler reports `gain` as redefined in `main.c`',
              why: 'Inside `main.c` the line appears once, thanks to the guard, so the compiler sees nothing wrong. The two copies only meet in a later step.',
            },
            {
              t: 'It builds, and both files share a single `gain`',
              why: 'Sharing one variable needs one definition and declarations everywhere else. Here every file that includes the header defines the variable itself.',
            },
          ],
        },
      ],
    },
    `Two details in that picture need a word.

The \`#ifndef UART_H\` / \`#define\` / \`#endif\` wrapper is an **include guard**. Remember that \`#include\` is text
pasting. A header can easily get included twice, once directly and once through another header, and without the guard
it would declare its types twice.

The \`static\` on \`tx_count\` makes that name private to \`uart.c\`. We'll come back to \`static\` in the lesson on
allocation.

## In C, a type is a size

In C the type of a variable decides how many bytes it occupies and how its bits are interpreted. You might expect the
language to say exactly how big an \`int\` is. It doesn't. For the classic type names, the standard fixes only
*minimum* ranges, and each compiler picks the real size for its target:

| Type | Standard guarantees | 8-bit AVR | Cortex-M / RISC-V32 / ESP32 | 64-bit Linux PC |
|---|---|---|---|---|
| \`char\` | at least 8 bits | 1 byte | 1 byte | 1 byte |
| \`short\` | at least 16 bits | 2 | 2 | 2 |
| \`int\` | at least 16 bits | **2** | 4 | 4 |
| \`long\` | at least 32 bits | 4 | **4** | **8** |
| \`long long\` | at least 64 bits | 8 | 8 | 8 |
| pointer | (none given) | 2 | 4 | 8 |

Look at what the bold cells tell you. \`int\` is not "a 32-bit integer": on a target where \`int\` is 16 bits,
\`1000 * 60\` overflows. And \`long\` is a different size on your test PC than on the board.

Even plain \`char\` is ambiguous. Whether it's signed or unsigned is the compiler's choice (unsigned by default on Arm,
signed on x86).

That's a problem for embedded code, because it talks to hardware whose registers and protocol fields have exact
widths. So embedded code uses the **fixed-width types** from \`<stdint.h>\`, whose names state the width:

| Type | Width | Range |
|---|---|---|
| \`uint8_t\` / \`int8_t\` | 8 bits | 0…255 / −128…127 |
| \`uint16_t\` / \`int16_t\` | 16 bits | 0…65 535 / −32 768…32 767 |
| \`uint32_t\` / \`int32_t\` | 32 bits | 0…4 294 967 295 / about ±2.1 × 10⁹ |
| \`uint64_t\` / \`int64_t\` | 64 bits | (not listed) |
| \`size_t\` (from \`<stddef.h>\`) | pointer-sized, unsigned | the type of \`sizeof\` and of object sizes |`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Which integer type?',
      md: `Ask what the value is, and the type follows:

- If its width is fixed by hardware or a protocol (a register, a packet field, a sample), use **\`uintN_t\`** of exactly that width.
- If it's a size or an array index, use **\`size_t\`**.
- If it's a small loop counter or general arithmetic, plain \`int\` or \`uint32_t\` is fine and usually fastest on a 32-bit core. A \`uint8_t\` counter saves nothing in a register and adds wrap-around risk, as the pulse loop showed.
- If it's a bit pattern, always use an **unsigned** type. Shifts and masks on signed values have corner cases, which the bitwise lesson covers.`,
    },
    `## The rules that change your numbers

Now that you know how wide each type is, the next question is what happens when you do arithmetic on them. C applies
two conversions before it computes anything, and they explain most of the surprises.

### Integer promotion: nothing is computed narrower than int

Before any arithmetic, C converts every operand whose type is narrower than \`int\` (\`char\`, \`short\`, \`uint8_t\`,
\`uint16_t\`, \`bool\`) to \`int\`. This is called **integer promotion**.

The exact rule is this: the operand becomes \`int\` if \`int\` can represent every value of its type, and
\`unsigned int\` otherwise. On a 32-bit MCU that means \`uint8_t\` and \`uint16_t\` both turn into **signed** \`int\`.
On an MCU with a 16-bit \`int\`, a \`uint16_t\` turns into \`unsigned int\`.

So \`uint8_t + uint8_t\` is computed as \`int + int\`. The addition itself can't overflow at 8 bits. The truncation
happens later, when you *store* the result back into a narrow variable.

### Usual arithmetic conversions: bringing two operands to one type

After promotion the two operands may still have different types. C then brings both to one common type.

If one type is wider and can represent every value of the other, the narrower operand is converted to it. \`int\` with
\`long long\` gives \`long long\`, and \`unsigned int\` with a 64-bit \`long long\` also gives \`long long\`.

The case that catches people is when the two have the same width but differ in signedness. Then **the signed one is
converted to unsigned**. That's how \`-1 < 1u\` comes out false: \`-1\` converted to \`unsigned int\` is
4 294 967 295, and that's not less than 1.

### What happens on overflow

What if the result doesn't fit? The answer depends on whether the type is signed:

- **Unsigned** arithmetic wraps modulo 2ⁿ. This is defined behaviour and your code may rely on it.
- **Signed** overflow is **undefined behaviour**. The compiler is allowed to assume it never happens and to optimise on that assumption. For example, GCC at \`-O2\` turns \`if (x + 1 < x)\` on an \`int\` into "never true" and deletes the branch. Because of promotion, this reaches code that looks unsigned too: with a 32-bit \`int\`, \`uint16_t a = 65535; a * a\` is a signed multiplication, and it overflows.
- Converting an out-of-range value *to a signed type* (for example \`(int8_t)0xF0\`) is **implementation-defined**, which means each compiler documents what it does. GCC and Clang keep the low bits, giving −16.

I used three terms there that have precise meanings, and you'll meet them in every later lesson:

| Term | Meaning | Example |
|---|---|---|
| Implementation-defined | The compiler must pick a behaviour and document it. Portable code must not depend on which. | size of \`int\`, signedness of \`char\`, right shift of a negative value |
| Unspecified | One of several allowed behaviours, no documentation required. | order in which function arguments are evaluated, so \`f(g(), h())\` may call \`h\` first |
| Undefined behaviour (UB) | The standard places no requirement at all. The program may crash, appear to work, or change when the optimisation level changes. | signed overflow, out-of-bounds access, reading an uninitialised local, dereferencing an invalid pointer |

When you hear "it worked in the debug build", suspect undefined behaviour first. Nothing checks for it at run time on
a microcontroller. You get no exception and no stack trace, only whatever the generated instructions happen to do.

Here are those rules in a program you can run on a PC:`,
    code(
      C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint8_t a = 200, b = 100;
    uint8_t sum8 = a + b;        /* computed as int 300, then truncated to 8 bits */
    int     sum  = a + b;        /* computed as int 300, kept                      */
    printf("sum8=%d sum=%d\n", sum8, sum);

    uint16_t x = 60000;
    x += 10000;                  /* 70000 does not fit in 16 bits: 70000 - 65536   */
    printf("x=%d\n", x);

    int      n = -1;
    unsigned u = 1;
    printf("n < u is %d\n", n < (int)u);   /* compare as signed: true              */
    printf("n < u is %d\n", (unsigned)n < u); /* what C does without the cast     */

    printf("sizeof: char=%zu short=%zu int=%zu long=%zu ptr=%zu\n",
           sizeof(char), sizeof(short), sizeof(int), sizeof(long), sizeof(void *));
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'On the 64-bit Linux host used to check this lesson, the output is: sum8=44 sum=300 / x=4464 / n < u is 1 / n < u is 0 / sizeof: char=1 short=2 int=4 long=8 ptr=8. On a 32-bit MCU the last line ends long=4 ptr=4 instead.',
        explain: [
          {
            lines: '7',
            md: 'Both operands are promoted to `int`, so the CPU adds two full registers and gets 300 (`0x12C`). The store then keeps only the low byte, `0x2C`, which is 44.',
          },
          {
            lines: '12',
            md: 'You can read `x += 10000` as `x = (uint16_t)((int)x + 10000)`. The sum is 70000, which is `0x11170`. The low 16 bits are `0x1170`, which is 4464.',
          },
          {
            lines: '17-18',
            md: 'If you wrote this plainly as `n < u`, the compiler would convert `n` to `unsigned` first. `-Wextra` reports that as "comparison of integer expressions of different signedness". These two lines spell out both interpretations with casts, so the file compiles without that warning.',
          },
        ],
      },
    ),
    {
      t: 'figure',
      caption:
        'How `uint8_t sum8 = a + b;` runs with a = 200 and b = 100: both operands are promoted to a 32-bit int, the sum 300 fits, and the store keeps only the low byte, 44.',
      svg: `<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
<defs><marker id="ec1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<g fill="currentColor" text-anchor="middle">
<text x="90" y="24">uint8_t operands</text>
<text x="350" y="24">int arithmetic</text>
<text x="565" y="24">store to uint8_t</text>
</g>
<rect x="30" y="50" width="120" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
<rect x="30" y="110" width="120" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
<rect x="250" y="80" width="50" height="36" fill="var(--surface)" stroke="currentColor"/>
<rect x="300" y="80" width="50" height="36" fill="var(--surface)" stroke="currentColor"/>
<rect x="350" y="80" width="50" height="36" fill="var(--surface)" stroke="var(--bad)" stroke-width="2"/>
<rect x="400" y="80" width="50" height="36" fill="var(--surface)" stroke="var(--ok)" stroke-width="2"/>
<rect x="515" y="80" width="100" height="36" rx="4" fill="var(--surface)" stroke="var(--ok)" stroke-width="2"/>
<g fill="currentColor" text-anchor="middle">
<text x="90" y="73">a = 0xC8</text>
<text x="90" y="133">b = 0x64</text>
<text x="275" y="103">00</text>
<text x="325" y="103">00</text>
<text x="375" y="103">01</text>
<text x="425" y="103">2C</text>
<text x="350" y="142">0x0000012C = 300</text>
<text x="565" y="103">0x2C = 44</text>
</g>
<text x="565" y="142" text-anchor="middle" fill="var(--muted)">0x100 is lost</text>
<g stroke="currentColor" stroke-width="1.5" fill="none">
<line x1="150" y1="68" x2="244" y2="92" marker-end="url(#ec1-arrow)"/>
<line x1="150" y1="128" x2="244" y2="106" marker-end="url(#ec1-arrow)"/>
<line x1="450" y1="98" x2="509" y2="98" marker-end="url(#ec1-arrow)"/>
</g>
<text x="320" y="192" text-anchor="middle" fill="var(--muted)">The sum never overflows in int; the loss happens at the store.</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'On a 32-bit MCU, `int16_t t = -5;` and `uint16_t limit = 10;`. What does `t < limit` evaluate to?',
          kind: 'code',
          choices: [
            {
              t: '1: both become `int`, and −5 < 10',
              ok: true,
              why: 'Both types are narrower than `int`, so promotion turns them into the `int` values −5 and 10. They now have the same type, no conversion to unsigned happens, and −5 is less than 10.',
            },
            {
              t: '0: −5 becomes 65 531 as an unsigned value',
              why: 'That conversion happens when a signed and an unsigned operand of the same width meet after promotion, as in `-1 < 1u`. Here promotion runs first, and it changes what the two operands are.',
            },
            {
              t: '0: the 16-bit comparison wraps −5 round',
              why: 'C never compares at a width narrower than `int`. Operands of 16 bits are promoted before the comparison.',
            },
            {
              t: 'Undefined: signed and unsigned are mixed',
              why: 'Mixed comparisons are defined by the conversion rules. The result can be surprising, but the standard says exactly what it is.',
            },
          ],
        },
      ],
    },
    {
      t: 'predict',
      q: 'This function is meant to return the average of two 8-bit ADC samples. What does `average(200, 100)` return?',
      code: C`
uint8_t average(uint8_t a, uint8_t b)
{
    return (a + b) / 2;
}`,
      choices: [
        {
          t: '150',
          ok: true,
          why: "Both operands are promoted to `int`, so the sum is 300 with nothing lost. The division gives 150, and 150 fits in the `uint8_t` return value. Promotion saved this code. It would break if the operands were `uint32_t` near their maximum, because then there's no wider type to promote to.",
        },
        {
          t: '22',
          why: "You'd get that if the addition were done in 8 bits (300 wraps to 44, and half of that is 22). C never does arithmetic narrower than `int`, though: the operands are promoted first.",
        },
        {
          t: '44',
          why: '44 is 300 truncated to 8 bits. But truncation only happens when a value is stored into a `uint8_t`, and here the division happens before that.',
        },
        {
          t: 'It is undefined behaviour',
          why: "For undefined behaviour you'd need signed overflow of the promoted type. 300 is nowhere near the limit of `int`.",
        },
      ],
      reveal:
        'Promotion to `int` is why arithmetic on small types usually "just works". It\'s also why the bug moves to wherever the value is stored or compared.',
    },
    {
      t: 'worked',
      title: 'A one-minute period on a 16-bit target',
      problem:
        'Code written for a Cortex-M is reused on an 8-bit AVR, where `int` is 16 bits. It sets a logging period with `uint32_t period_ms = 60 * 1000;`. Find out whether `period_ms` holds 60 000 on the AVR, and change the line so it does on every target.',
      steps: [
        {
          ask: 'What type do the constants `60` and `1000` have?',
          md: 'An integer constant with no suffix has type `int` when its value fits in `int`, and both of these fit. So `60 * 1000` is an `int` times an `int`, computed as `int`, whatever the type of the destination.',
        },
        {
          ask: 'Does the product fit in a 16-bit `int`?',
          md: 'A 16-bit `int` holds −32 768 to 32 767. The product is 60 000, which is larger than 32 767, so the multiplication overflows a signed type. That is undefined behaviour, and you cannot rely on the value that reaches `period_ms`.',
        },
        {
          ask: 'Why does the `uint32_t` destination not help?',
          md: 'The destination type is applied only when the finished `int` result is stored. The overflow has already happened by then. It is the same two-stage rule as before: compute at the width of the operands, then convert at the store.',
        },
        {
          ask: 'What is the smallest change that makes the multiplication at least 32 bits wide on every target?',
          md: 'Widen one operand before the multiplication: `uint32_t period_ms = 60UL * 1000UL;`. An `unsigned long` is at least 32 bits everywhere, so the product 60 000 is computed without overflow on the AVR, and the Cortex-M result is unchanged.',
        },
      ],
      takeaway:
        'Before you trust a constant expression on a new target, compare its largest intermediate value with the range of `int` on that target. A suffix or a cast on one operand sets the width of the whole calculation.',
    },
    clab({
      title: 'Read: widths and conversions on Bench-MCU',
      prompt: `**Predict first.** Write down the six lines this program prints on Bench-MCU (32-bit, \`int\` and \`long\` both 4 bytes, pointers 4 bytes). Then run it and compare. Explain every line you got wrong before moving on.`,
      readOnly: true,
      starter: C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint8_t a = 200, b = 100;
    uint8_t sum8 = a + b;
    int sum = a + b;
    printf("%d %d\n", sum8, sum);

    int8_t t = (int8_t)0xF0;
    printf("%d\n", t);

    uint32_t big = 0xFFFFFFFFu;
    big = big + 1;
    printf("%u\n", big);

    int n = -1;
    unsigned int u = 1;
    if (n < u) {
        puts("-1 is less than 1");
    } else {
        puts("-1 is NOT less than 1");
    }

    uint8_t count = 250;
    count += 10;
    printf("%d\n", count);

    printf("%d %d %d\n", (int)sizeof(int), (int)sizeof(long), (int)sizeof(char *));
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint8_t a = 200, b = 100;
    uint8_t sum8 = a + b;
    int sum = a + b;
    printf("%d %d\n", sum8, sum);

    int8_t t = (int8_t)0xF0;
    printf("%d\n", t);

    uint32_t big = 0xFFFFFFFFu;
    big = big + 1;
    printf("%u\n", big);

    int n = -1;
    unsigned int u = 1;
    if (n < u) {
        puts("-1 is less than 1");
    } else {
        puts("-1 is NOT less than 1");
    }

    uint8_t count = 250;
    count += 10;
    printf("%d\n", count);

    printf("%d %d %d\n", (int)sizeof(int), (int)sizeof(long), (int)sizeof(char *));
    return 0;
}
`,
      tests: [
        { name: 'output matches the conversion rules', stdout: '44 300\n-16\n0\n-1 is NOT less than 1\n4\n4 4 4\n' },
      ],
      hints: [
        'Work each expression in two stages: first the arithmetic at the width of `int` (or wider), then the store into the destination type.',
        "`0xF0` is 240. An `int8_t` holds −128…127, so the stored bit pattern `1111 0000` is read as a two's complement number: 240 − 256.",
        'For `n < u`, the signed operand is converted to unsigned before the comparison. What is −1 as a 32-bit unsigned value?',
      ],
      explain: `Line by line: 300 truncated to 8 bits is 44, kept as \`int\` it is 300. \`0xF0\` as a signed byte is −16. \`0xFFFFFFFF + 1\` wraps to 0, which is defined for unsigned types. \`-1\` becomes 4 294 967 295 in the comparison, so it is not less than 1. 250 + 10 = 260, minus 256 is 4. \`int\`, \`long\` and pointers are all 4 bytes on a 32-bit MCU; on your PC \`long\` and pointers are 8.`,
    }),
    `## Control flow and functions: what C doesn't check

The statements will look like Java or JavaScript to you: \`if\`/\`else\`, \`for\`, \`while\`, \`do … while\`, \`switch\`. The
differences are in what is *not* checked for you.

- **Any integer is a condition.** Zero is false, everything else is true. So \`if (x = 5)\` assigns, then tests 5, and is always true. \`-Wall\` warns about it.
- **\`switch\` falls through.** If you leave out \`break\`, execution continues into the next \`case\`.
- **Arguments are passed by value.** A function receives *copies*. To let a function change the caller's variable, you pass its address. That's the subject of the next lesson.
- **A function must be declared before it is called.** In C99 and later, calling an undeclared function is an error or at least a loud warning (\`implicit declaration of function\`).
- **\`void f(void)\`** means "no parameters". **A local variable has no default value**: until you assign it, it holds whatever bytes were left on the stack.
- **There are no exceptions.** A function reports failure through its return value, and nothing forces the caller to look at it.

## The preprocessor is a text editor

One more piece of the C model is the preprocessor, the first step in the table at the top. The thing to remember about
\`#define\` is that it doesn't create a variable or a function. It records a text replacement, and that replacement is
applied before the compiler parses anything.

That makes macros useful for constants and register addresses. It also makes them treacherous when they take
arguments:`,
    code(
      C`
#include <stdio.h>

#define BAD_DOUBLE(x)  x + x
#define GOOD_DOUBLE(x) ((x) + (x))

int main(void)
{
    printf("%d\n", 10 * BAD_DOUBLE(3));    /* expands to 10 * 3 + 3      */
    printf("%d\n", 10 * GOOD_DOUBLE(3));   /* expands to 10 * ((3) + (3)) */
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'This prints 33, then 60. The first macro goes wrong because the pasted text has no parentheses. You need them around the macro argument and around the whole expansion.',
      },
    ),
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Macro arguments are evaluated every time they appear',
      md: `Parentheses don't fix everything. \`GOOD_DOUBLE(read_adc())\` expands to \`((read_adc()) + (read_adc()))\`, so it starts
**two** conversions where you meant one.

\`GOOD_DOUBLE(i++)\` is worse. It modifies \`i\` twice with no **sequence point** between the two changes. A sequence
point is a place, such as the end of a full expression or the \`;\` of a statement, where all earlier side effects are
guaranteed complete. Two changes to one variable without a sequence point between them is undefined behaviour.

So when a macro behaves like a function, write a \`static inline\` function instead. It's type-checked, it evaluates
each argument once, and it compiles to the same instructions.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A header defines `#define MAX(a, b) ((a) > (b) ? (a) : (b))`. How many ADC conversions does one use of `MAX(read_adc(), limit)` start?',
          kind: 'code',
          choices: [
            {
              t: 'Two if the reading exceeds `limit`, else one',
              ok: true,
              why: 'The expansion is `((read_adc()) > (limit) ? (read_adc()) : (limit))`. The comparison always calls `read_adc()`, and the chosen branch calls it again when the first reading was larger. The value you get back then comes from a second, different conversion.',
            },
            {
              t: 'Always one, as the parentheses protect it',
              why: 'Parentheses fix precedence. They do not stop the pasted text from appearing, and being evaluated, in more than one place.',
            },
            {
              t: 'Always two, as `a` appears twice in the macro',
              why: 'The conditional operator evaluates only one of its two branches, so the second appearance of the argument runs only some of the time.',
            },
            {
              t: 'None until the result is actually used',
              why: 'C evaluates an expression where it appears. Nothing waits until the result is needed.',
            },
          ],
        },
      ],
    },
    clab({
      title: 'Debug: the countdown that runs off the start of the buffer',
      prompt: `\`print_reversed\` should print the bytes of a buffer from last to first. Run it: it does not stop at index 0. Find out why the loop condition can never be false, fix the loop, and make sure it also handles a length of 0.

Expected output:

\`[44][33][22][11]\` on the first line, then an empty line for the zero-length call.`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

static void print_reversed(const uint8_t *buf, uint32_t n)
{
    for (uint32_t i = n - 1; i >= 0; i--) {
        printf("[%02X]", buf[i]);
    }
    printf("\n");
}

int main(void)
{
    uint8_t data[4] = { 0x11, 0x22, 0x33, 0x44 };
    print_reversed(data, 4);
    print_reversed(data, 0);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

static void print_reversed(const uint8_t *buf, uint32_t n)
{
    for (uint32_t i = n; i > 0; i--) {
        printf("[%02X]", buf[i - 1]);
    }
    printf("\n");
}

int main(void)
{
    uint8_t data[4] = { 0x11, 0x22, 0x33, 0x44 };
    print_reversed(data, 4);
    print_reversed(data, 0);
    return 0;
}
`,
      tests: [{ name: 'prints four bytes reversed, then nothing for n = 0', stdout: '[44][33][22][11]\n\n' }],
      hints: [
        'What type is `i`? List the values for which `i >= 0` is false.',
        'When `i` is 0 and the loop runs `i--`, the value wraps to 4 294 967 295. `buf[i]` then reads far outside the array. And what is the starting value `n - 1` when `n` is 0?',
        'Count from `n` down to 1 and index with `i - 1`. The condition `i > 0` *can* become false, and `n == 0` runs zero times.',
      ],
      explain: `An unsigned value is never negative, so \`i >= 0\` is always true. The idiom for counting down with an unsigned index is \`for (i = n; i > 0; i--) use(buf[i - 1]);\`. Changing \`i\` to \`int\` also works for small buffers but reintroduces a signed/unsigned comparison against \`n\`. With \`n = 0\`, the original also computed \`0 - 1\` and started at index 4 294 967 295.`,
    }),
    clab({
      title: 'Debug: a unit-conversion macro',
      prompt: `The timer on this board ticks 10 times per millisecond. \`MS_TO_TICKS\` converts milliseconds to ticks, but both results below are wrong. Work out the text the preprocessor actually produces for each use, then fix the macro (or replace it with a function) so the program prints:

\`timeout = 250 ticks\`
\`reloads = 20\``,
      starter: C`
#include <stdint.h>
#include <stdio.h>

#define TICKS_PER_MS 10
#define MS_TO_TICKS(ms) ms * TICKS_PER_MS

int main(void)
{
    uint32_t base = 20, extra = 5;

    uint32_t timeout = MS_TO_TICKS(base + extra);
    printf("timeout = %u ticks\n", timeout);

    uint32_t reloads = 1000 / MS_TO_TICKS(5);
    printf("reloads = %u\n", reloads);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

#define TICKS_PER_MS 10
#define MS_TO_TICKS(ms) ((ms) * TICKS_PER_MS)

int main(void)
{
    uint32_t base = 20, extra = 5;

    uint32_t timeout = MS_TO_TICKS(base + extra);
    printf("timeout = %u ticks\n", timeout);

    uint32_t reloads = 1000 / MS_TO_TICKS(5);
    printf("reloads = %u\n", reloads);
    return 0;
}
`,
      tests: [{ name: 'both conversions are correct', stdout: 'timeout = 250 ticks\nreloads = 20\n' }],
      hints: [
        'The preprocessor pastes the argument text into the replacement text and knows nothing about precedence. Write out, character for character, what each of the two uses becomes. Which operator in each result binds first?',
        'The first use becomes `base + extra * 10`. The second becomes `1000 / 5 * 10`, and division and multiplication have equal precedence and group left to right.',
        'Parenthesise the parameter *and* the whole replacement: `((ms) * TICKS_PER_MS)`.',
      ],
      explain: `The buggy macro printed 70 (\`20 + 5 * 10\`) and 2000 (\`(1000 / 5) * 10\`). Two sets of parentheses fix two different problems: \`(ms)\` protects against low-precedence operators inside the argument, the outer pair protects against operators around the macro use. A \`static inline uint32_t ms_to_ticks(uint32_t ms)\` has neither problem.`,
    }),
    {
      t: 'exercise',
      prompt:
        'A battery monitor on an MCU with a **16-bit** `int` computes `uint32_t mv = adc * 3300 / 4095;` where `adc` is a `uint16_t` holding 4000. The intended result is 3223. Explain what goes wrong and give the smallest change that fixes it on every target.',
      hints: [
        'Start with the multiplication on its own. What type does `adc * 3300` have after promotion on a target where `int` is 16 bits? Can that type represent 13 200 000?',
        "On that target a 16-bit `int` can't represent every `uint16_t` value, so `adc` promotes to `unsigned int`, which is also 16 bits. The multiplication wraps modulo 65 536 before the result is ever widened.",
        'The type of the *destination* has no effect on how the right-hand side is computed. You need to make one operand 32 bits wide before the multiplication happens.',
      ],
      solution:
        "The multiplication is carried out in 16-bit `unsigned int`. So 4000 × 3300 = 13 200 000 wraps to 13 200 000 mod 65 536 = 27 264, and 27 264 / 4095 = 6. The assignment to `uint32_t` happens after the damage is done. The fix is `uint32_t mv = (uint32_t)adc * 3300u / 4095u;` (or you can write the constant as `3300UL`). On a 32-bit MCU the original line happens to work because `int` is wide enough there, and that's exactly why this bug survives until the code is ported.",
    },
    `## A harder case: the same line on two targets

It's routine to develop code on one chip and reuse it on another, so let's look at a line that changes meaning when
you do. Take \`uint32_t elapsed = now - start;\` where both operands are \`uint16_t\` timer captures and the timer
wrapped between them (\`start = 65000\`, \`now = 200\`).

- If you store the difference in a **\`uint16_t\`**, you get \`(200 − 65000) mod 65536 = 736\`, which is the true elapsed count. Unsigned wrap-around is what makes timer differences work.
- If you store it in a \`uint32_t\` on a 32-bit target, the subtraction happens in \`int\` and gives −64 800. That then converts to 4 294 902 496.

The rule to take from this: decide the width each calculation must happen in, and state it with a cast or a correctly
typed intermediate variable. Don't let the promotion rules decide for you.`,
    {
      t: 'worked',
      title: 'A timeout that survives the counter wrapping',
      problem: `A \`uint32_t ms_ticks\` counter goes up by one every millisecond and wraps to 0 after 2³² ms, about 49.7 days. A link monitor declares the link lost if no message arrives within \`timeout = 1000\` ms. The last message arrived at \`start = 4 294 967 000\`, shortly before the wrap.

Compare two ways of testing for expiry, at \`now = 4 294 967 100\` (100 ms later) and at \`now = 704\` (1000 ms later, after the wrap):

- deadline form: \`if (now >= start + timeout)\`
- elapsed form: \`if (now - start >= timeout)\``,
      steps: [
        {
          ask: 'What is `start + timeout` in 32-bit unsigned arithmetic?',
          md: '4 294 967 000 + 1000 = 4 294 968 000, which is more than 2³² − 1 = 4 294 967 295. Unsigned arithmetic wraps modulo 2³² = 4 294 967 296, so the deadline comes out as 4 294 968 000 − 4 294 967 296 = 704.',
        },
        {
          ask: 'What does the deadline form report at `now = 4 294 967 100`?',
          md: '`4 294 967 100 >= 704` is true, so it declares the link lost after only 100 ms.',
        },
        {
          ask: 'What does the elapsed form compute at the same moment?',
          md: '`now - start` = 4 294 967 100 − 4 294 967 000 = 100. That is less than 1000, so nothing has expired, which is correct.',
        },
        {
          ask: 'And at `now = 704`, after the counter has wrapped?',
          md: '`704 - 4 294 967 000` wraps modulo 2³² to 704 + 4 294 967 296 − 4 294 967 000 = 1000. Since 1000 >= 1000, the timeout expires exactly on time. The subtraction wraps the same way the counter did, so the wrap cancels out.',
        },
      ],
      takeaway:
        'Compare elapsed time, `now - start`, with the timeout, with all three values the same unsigned width, and never compare `now` with a precomputed deadline. To test it, start the counter a few hundred ticks before the wrap in a PC test, so you do not have to wait 49.7 days on a board.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Arithmetic bugs that reach an output',
      md: `On a board, a conversion bug drives hardware. The pulse loop at the top of this lesson never returns, so it would keep
pulsing whatever is attached, and a timeout that expires early or never expires leaves an output in the wrong state.

Before new arithmetic drives a real output:

- Run it on your PC first, built with \`-Wall -Wextra\`, and feed it the edge values: 0, the type's maximum, and the values either side of a wrap.
- Work out the widths for the target you will run on, not for your PC. \`int\` and \`long\` differ between them.
- Give every loop that drives an output a bound you have checked, and run the first build on a development board with the output disconnected or driving only an LED.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'ISO/IEC 9899:201x committee draft N1570 (C11)',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
          note: '§6.3.1 conversions, §3.4 behaviour definitions, §5.1.1.2 translation phases',
        },
        {
          title: 'GCC manual: C implementation-defined behaviour — integers',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Integers-implementation.html',
        },
        {
          title: 'SEI CERT C: INT30-C, INT31-C, INT02-C',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
        },
      ],
    },
  ],
  quiz: [
    {
      q: "The linker reports `undefined reference to 'adc_read'`. The file that calls it includes `adc.h`, which declares the function. What is the most likely cause?",
      kind: 'concept',
      choices: [
        {
          t: 'No object file in the link defines `adc_read`',
          ok: true,
          why: 'The declaration in the header was enough to satisfy the compiler. The linker then went looking for an object file that *defines* the symbol and found none.',
        },
        {
          t: 'The header `adc.h` is missing its include guard',
          why: "A missing guard gives you duplicate declarations or redefinition errors at compile time. It can't make a definition disappear at link time.",
        },
        {
          t: 'The function was called before it was declared',
          why: 'The compiler would catch that as an implicit declaration, one step before the linker runs. This message came from the linker.',
        },
        {
          t: 'The return type in the header does not match the definition',
          why: "A mismatched declaration gives you a compile-time conflict (if the definition is visible) or silent misbehaviour. The symbol name would still resolve, so the linker wouldn't complain.",
        },
      ],
    },
    {
      q: 'What does this print on a 32-bit MCU?',
      code: C`
uint8_t x = 0;
x = x - 1;
printf("%d\n", x);`,
      kind: 'code',
      choices: [
        {
          t: '255',
          ok: true,
          why: '`x - 1` is computed as `int`, and the result is −1. Storing −1 into a `uint8_t` keeps only the low eight bits, which are `0xFF`.',
        },
        {
          t: '-1',
          why: "The subtraction does produce −1 as an `int`. But that result is stored back into an unsigned 8-bit variable before it's printed, and that variable can't hold a negative value.",
        },
        {
          t: '4294967295',
          why: "That's what −1 becomes when it's converted to a 32-bit unsigned type. The variable here is only 8 bits wide.",
        },
        {
          t: 'Undefined behaviour',
          why: 'Converting to an unsigned type is fully defined: the value is reduced modulo 2⁸.',
        },
      ],
    },
    {
      q: 'A protocol document says a packet starts with "a 16-bit length, then a 32-bit sequence number". Which declarations express that reliably on every compiler?',
      kind: 'concept',
      choices: [
        {
          t: '`uint16_t length; uint32_t sequence;`',
          ok: true,
          why: 'A fixed-width type has exactly the width in its name on every implementation that provides it, so the declarations match the document everywhere.',
        },
        {
          t: '`short length; long sequence;`',
          why: '`long` is 4 bytes on a 32-bit MCU and 8 on 64-bit Linux. Your host-side test tools would disagree with the firmware about the packet layout.',
        },
        {
          t: '`int length; int sequence;`',
          why: "`int` is 16 bits on small MCUs and 32 on larger ones, so you couldn't depend on the width of either field.",
        },
        {
          t: '`unsigned length; unsigned long long sequence;`',
          why: 'The standard only gives these types minimum widths. On common targets they come out as 32 and 64 bits, where the document asks for 16 and 32.',
        },
      ],
    },
    {
      q: 'A function checks a user-supplied index with `if (index < sizeof(table))`, where `index` is an `int` holding −1. What happens?',
      kind: 'security',
      choices: [
        {
          t: 'The check fails, because −1 is converted to a huge unsigned value',
          ok: true,
          why: '`sizeof` yields a `size_t`, which is an unsigned type, so the signed operand is converted to unsigned. Here the conversion happens to reject the bad index. If you reverse the comparison or mix in some arithmetic, the same rule lets bad values through.',
        },
        {
          t: 'The check passes, because −1 is less than any size a table can have',
          why: "That's the answer in ordinary mathematics. C only compares after converting both sides to a common type, and the common type here is unsigned.",
        },
        {
          t: 'The compiler rejects the comparison of an `int` with a `size_t`',
          why: 'Mixed comparisons are legal C. The most you get is a warning with `-Wextra`.',
        },
        {
          t: 'The behaviour is undefined, because a negative index is compared',
          why: 'Converting signed to unsigned is well defined (modulo 2ⁿ). The result is surprising, but the standard says exactly what it is.',
        },
      ],
    },
    {
      q: 'Which statement about undefined behaviour is correct?',
      kind: 'concept',
      choices: [
        {
          t: 'The compiler may assume it never happens, so the visible effect can change with optimisation level',
          ok: true,
          why: 'An optimiser reasons "this can\'t overflow" or "this can\'t be NULL here", and deletes or reorders code on that basis. Change the optimisation level and a different set of those decisions gets made.',
        },
        {
          t: 'It always causes a HardFault or a reset on a microcontroller',
          why: 'A fault is one possible outcome. Silent corruption and apparently correct operation are equally allowed, and they are more common.',
        },
        {
          t: 'The compiler must document what it does in each case it meets',
          why: "That obligation belongs to implementation-defined behaviour. For undefined behaviour the standard doesn't require anything at all.",
        },
        {
          t: 'It only matters on desktop compilers; embedded compilers generate what you wrote',
          why: 'Embedded toolchains are the same GCC and Clang, with the same optimiser. `-O2` and `-Os` are the normal settings for firmware.',
        },
      ],
    },
    {
      q: 'What does `SQUARE(n + 1)` evaluate to when `n` is 3?',
      code: '#define SQUARE(x) x * x',
      kind: 'code',
      choices: [
        {
          t: '7',
          ok: true,
          why: 'The preprocessor pastes the text in, giving `n + 1 * n + 1`. The multiplication goes first, so that is `3 + 3 + 1`.',
        },
        {
          t: '16',
          why: "That's what a function would return. A macro substitutes text, and without parentheses the multiplication binds tighter than the additions.",
        },
        {
          t: '10',
          why: 'Write out the expansion again and count the multiplications. There is only one, `1 * n`.',
        },
        {
          t: 'It does not compile',
          why: 'The expansion `n + 1 * n + 1` is a perfectly valid expression, and that is what makes this bug hard to see.',
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ lesson 2 */
const pointers: Lesson = {
  id: 'ec-pointers',
  title: 'Pointers and memory addresses',
  minutes: 55,
  summary: `A pointer is an address with a type attached. You'll see how to read and write through one, and why everything a driver does to hardware goes through a pointer.`,
  skills: ['ec-pointers-read-write', 'ec-out-params'],
  blocks: [
    `## What pointers are for

Firmware controls hardware through fixed addresses. For example, the Bench-MCU datasheet (\`docs/BENCH_MCU.md\`) says
the GPIO output latch is the 32-bit register at address \`0x4000_0004\`. Turning on an LED means storing a number at
exactly that address.

So you need a way to say "read or write the bytes at address X". Python and Java don't give you one. C does, and the
mechanism is the **pointer**: a variable that holds a memory address.

Pointers have a second job: they're how a function changes its caller's variables. A C function returns one value and
receives copies of its arguments. So what does a function such as \`read_sensor()\` do when it must return both a
reading and a success flag? The caller hands it the *address* of one of its own variables, and the function stores the
reading there.

## How a pointer works: an address plus a type

Picture memory as a long row of bytes, each with a numbered address. A pointer is a variable whose value is one of
those numbers.

An address alone isn't enough to use the memory, though. The pointer's **type** records what lives at that address,
and that tells the compiler two things:

1. how many bytes to read or write when the pointer is followed (1 for \`uint8_t *\`, 4 for \`uint32_t *\`), and
2. how to interpret them (signed, unsigned, a struct with fields, …).

Two operators do all the work:

| Operator | Reads as | Example | Result |
|---|---|---|---|
| \`&x\` | "address of \`x\`" | \`uint32_t *p = &x;\` | \`p\` now holds the address where \`x\` is stored |
| \`*p\` | "the object \`p\` points to" (dereference) | \`*p = 7;\` | writes 7 into the object at that address, which here is \`x\` |

Following a pointer to the object it points at is called **dereferencing** it.

One thing trips up nearly everyone at first: the \`*\` in a declaration (\`uint32_t *p\`) is not the dereference
operator. There it's part of the type, and it means "\`p\` is a pointer to \`uint32_t\`".`,
    {
      t: 'ascii',
      caption:
        'What memory looks like after `uint32_t x = 5; uint32_t *p = &x;` on a 32-bit little-endian MCU. The addresses are examples.',
      text: `address       contents (bytes)        C name     value
0x2000FFF8    05 00 00 00             x          5
0x2000FFF4    F8 FF 00 20             p          0x2000FFF8   (the address of x)

*p = 7;   -> CPU loads 0x2000FFF8 from p, then stores 07 00 00 00 at that address
x         -> now 7`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In the picture, `x` holds 5 at `0x2000FFF8` on a little-endian MCU, and `p` points at it. What does `*(uint8_t *)p` read?',
          kind: 'code',
          choices: [
            {
              t: '5, the byte stored at 0x2000FFF8',
              ok: true,
              why: 'The cast keeps the address and changes the type, so the dereference reads one byte from `0x2000FFF8`. On a little-endian MCU the lowest byte of `x`, `05`, is stored first.',
            },
            {
              t: '0xF8, the low byte of the address in p',
              why: 'Those bytes belong to `p` itself, at `0x2000FFF4`. A dereference follows `p` to the address it holds and reads what is stored there.',
            },
            {
              t: '0, the most significant byte of x',
              why: 'On a little-endian MCU the least significant byte comes first in memory, and a one-byte read gets the byte at the lowest address.',
            },
            {
              t: '0x2000FFF8, the address held in p',
              why: 'That is the value of `p`. The `*` goes to that address and reads the object there, so the result is data, not an address.',
            },
          ],
        },
      ],
    },
    `Notice that \`p\` takes 4 bytes in that picture. On a 32-bit MCU every pointer is 4 bytes, whatever it points to,
because an address is 32 bits.

## On hardware: a register is a dereferenced constant address

Now back to the LED. A peripheral register isn't a variable. Nobody declared it, and it has no name the linker knows,
so there's nothing to take the address of with \`&\`. What you have is the number in the datasheet. You turn that
number into a pointer with a cast:`,
    code(
      C`
#include <stdint.h>

#define GPIO_OUT_ADDR 0x40000004u

void led_on(void)
{
    volatile uint32_t *gpio_out = (volatile uint32_t *)GPIO_OUT_ADDR;
    *gpio_out = 1u << 5;       /* store 0x20 at address 0x40000004 */
}

/* The same thing folded into one macro, as vendor headers do: */
#define GPIO_OUT (*(volatile uint32_t *)0x40000004u)
/* GPIO_OUT = 1u << 5; */
`,
      'reviewed',
      {
        caption:
          'This is written against docs/BENCH_MCU.md. It compiles on a PC, but if you ran it there it would crash, because address 0x40000004 is only a register on Bench-MCU. You can try it in the lab below.',
        explain: [
          {
            lines: '7',
            md: 'The cast turns the integer `0x40000004` into "pointer to a 32-bit unsigned object at that address". `volatile` tells the compiler that this object can change, or have effects, outside the program\'s view. It gets its own lesson later.',
          },
          {
            lines: '8',
            md: 'The CPU executes a 32-bit store. This address decodes to the GPIO block on the peripheral bus, not to RAM, so the value lands in the output latch and pin 5 goes high.',
          },
          {
            lines: '12',
            md: 'Read the macro from the inside out: first the number, then the cast to a pointer, then the dereference. What you end up with behaves like a variable called `GPIO_OUT`.',
          },
        ],
      },
    ),
    {
      t: 'figure',
      caption:
        'What `*gpio_out = 1u << 5;` does on Bench-MCU: the CPU issues a 32-bit store to 0x40000004, the address decodes to the GPIO block and not to RAM, and bit 5 of the output latch drives pin 5. Simplified: the bus is drawn as a single arrow.',
      svg: `<svg viewBox="0 0 700 240" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
<defs><marker id="ec2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<rect x="20" y="85" width="130" height="64" rx="6" fill="var(--surface)" stroke="currentColor"/>
<rect x="260" y="85" width="140" height="64" rx="6" fill="var(--surface)" stroke="currentColor"/>
<rect x="480" y="20" width="200" height="50" rx="6" fill="none" stroke="var(--muted)" stroke-dasharray="5 4"/>
<rect x="480" y="120" width="200" height="64" rx="6" fill="var(--surface)" stroke="var(--copper)" stroke-width="2"/>
<g fill="currentColor" text-anchor="middle">
<text x="85" y="111">CPU</text>
<text x="85" y="134">32-bit store</text>
<text x="330" y="111">address</text>
<text x="330" y="134">decoder</text>
<text x="580" y="146">GPIO output latch</text>
<text x="580" y="170">bit 5 = 1</text>
<text x="205" y="105">0x40000004</text>
</g>
<text x="580" y="50" text-anchor="middle" fill="var(--muted)">RAM: not selected</text>
<g stroke="currentColor" stroke-width="1.5" fill="none">
<line x1="150" y1="117" x2="254" y2="117" marker-end="url(#ec2-arrow)"/>
<line x1="400" y1="130" x2="474" y2="148" marker-end="url(#ec2-arrow)"/>
<line x1="580" y1="184" x2="580" y2="214"/>
</g>
<line x1="400" y1="104" x2="474" y2="52" stroke="var(--muted)" stroke-dasharray="4 4"/>
<circle cx="580" cy="218" r="4" fill="var(--sig1)"/>
<text x="594" y="223" fill="currentColor">pin 5 high</text>
</svg>`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Before your first register write on a real board',
      md: `A store to a peripheral address changes hardware at once, so a wrong address or a wrong value changes the wrong
thing. Notice also that \`*gpio_out = 1u << 5;\` writes all 32 bits of the latch: pin 5 goes high, and every other pin
that latch drives goes low, including any that were holding something on.

- Check the address and the bit number against the datasheet, digit by digit, before the first run.
- Find out what is wired to every pin the write can change, not only the one you meant to change.
- Run the code in the simulator first, then on a development board with nothing on those pins but LEDs or a meter.`,
    },
    `## Worked example: returning a result through an out parameter

That was the hardware use. Here's the other one from the start of the lesson, a function that hands back a result and
a success flag. A parameter the function writes its result through is called an **out parameter**.`,
    code(
      C`
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

/* Converts a raw 12-bit ADC code to millivolts. Returns false if raw is out of range. */
static bool adc_to_mv(uint16_t raw, uint32_t *mv_out)
{
    if (raw > 4095 || mv_out == NULL) {
        return false;                    /* *mv_out is left untouched */
    }
    *mv_out = (uint32_t)raw * 3300u / 4095u;
    return true;
}

int main(void)
{
    uint32_t mv = 0;
    if (adc_to_mv(2048, &mv)) {
        printf("ok, %u mV\n", (unsigned)mv);
    }
    if (!adc_to_mv(5000, &mv)) {
        printf("rejected, mv still %u\n", (unsigned)mv);
    }
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'This prints "ok, 1650 mV" then "rejected, mv still 1650". The second call failed, so it left the caller\'s variable alone.',
        explain: [
          {
            lines: '6',
            md: "The return value says whether the call succeeded. The result itself travels through `mv_out`, which is a copy of the *address* of the caller's variable.",
          },
          {
            lines: '8',
            md: 'A function that receives a pointer from somewhere else should check it before using it. `NULL` is the conventional "points at nothing" value.',
          },
          {
            lines: '11',
            md: "This is one store through the pointer. It writes into `mv`, which lives in `main`'s stack frame.",
          },
          {
            lines: '18',
            md: '`&mv` passes the address. If you passed `mv` you would get a type error. If you passed an uninitialised pointer variable, it would compile and then write to a random address.',
          },
        ],
      },
    ),
    `## NULL, and why it is weaker on a microcontroller

The example checked its pointer against \`NULL\`. \`NULL\` is a pointer value guaranteed not to point at any object, and
dereferencing it is undefined behaviour.

On a PC you find out quickly when you get this wrong. The operating system leaves address 0 unmapped, so the program
dies at once with a segmentation fault.

A microcontroller has no operating system to do that for you. On many Cortex-M parts address 0 is the start of flash
or an alias of the vector table. So **reading** through a null pointer quietly returns the bytes found there
(typically the initial stack pointer value), and a \`p->field\` read at a small offset returns part of a vector. Writes
to flash addresses usually fault or are ignored.

Do not expect a crash to tell you a pointer was null. Check it.

## Pointers to pointers

A pointer is itself a variable with an address, so you can point at it too. \`char **pp\` is "the address of a variable
that holds the address of a \`char\`".

Where would you use that? It's the out-parameter pattern again. Sometimes a function needs to change *where the
caller's pointer points*, for example to advance a parse cursor or to return a buffer. To let it do that, you pass the
address of that pointer.

## const and pointers

With a pointer there are two things that can be read-only: the pointer itself, and what it points at. \`const\` can
apply to either or both, and the way to tell which is to read the declaration from right to left.

| Declaration | Read as | \`*p = 1\` | \`p = &other\` |
|---|---|---|---|
| \`uint8_t *p\` | pointer to \`uint8_t\` | allowed | allowed |
| \`const uint8_t *p\` | pointer to read-only \`uint8_t\` | **error** | allowed |
| \`uint8_t *const p\` | read-only pointer to \`uint8_t\` | allowed | **error** |
| \`const uint8_t *const p\` | read-only pointer to read-only \`uint8_t\` | **error** | **error** |

The form you'll write most often is the second row. \`const uint8_t *data\` in a parameter list is a promise from the
function, checked by the compiler, that it won't modify the caller's buffer.

Use it on every pointer parameter that is only read. It documents the interface, and it lets callers pass data that
lives in flash.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Declaring a pointer is not the same as having somewhere to point',
      md: `\`uint32_t *result; read_sensor(result);\` passes whatever bytes happened to be in the local variable \`result\`. The
function then writes four bytes to that arbitrary address. The correct form declares the storage and passes its
address: \`uint32_t result; read_sensor(&result);\`.

There's a second classic mistake in declarations. \`int *a, b;\` declares one pointer and one \`int\`, because the
\`*\` binds to the name and not to the type.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Inside `void show(const uint8_t *p)`, someone writes `uint8_t *w = (uint8_t *)p; *w = 0;`. The caller passed a `static const` table that the linker placed in flash. What happens?',
          kind: 'security',
          choices: [
            {
              t: 'It builds; the store faults or does nothing',
              ok: true,
              why: 'The cast removes `const`, so the compiler has nothing left to check. At run time the store goes to a flash address, and as this lesson described, writes to flash usually fault or are ignored.',
            },
            {
              t: 'The compiler rejects the store through `w`',
              why: 'The compiler checks the type of `w`, and `w` is a plain `uint8_t *`. The cast told it to stop checking.',
            },
            {
              t: 'The byte in the flash table is set to 0',
              why: 'An ordinary store does not change flash the way it changes RAM, so the table keeps its contents. The cast changed only what the compiler allows.',
            },
            {
              t: 'The cast gives `w` a writable copy of it',
              why: 'A cast converts the pointer value. It copies no data, so `w` holds the same address as `p`.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Handing back a position through a pointer to a pointer',
      problem:
        'A receive routine needs a function that finds the first byte equal to `value` in a buffer and hands the caller a pointer to it. The function returns `true` or `false`, so the pointer has to travel through an out parameter. The received bytes are `rx[4] = { 0x7E, 0x01, 0x55, 0x7E }`, and for this example `rx` starts at `0x2000_0100`. Trace a search for `0x55`, then a search for `0x99`.',
      code: C`
static bool find_marker(const uint8_t *buf, size_t len, uint8_t value,
                        const uint8_t **where)
{
    if (buf == NULL || where == NULL) {
        return false;
    }
    for (size_t i = 0; i < len; i++) {
        if (buf[i] == value) {
            *where = &buf[i];          /* store into the caller's pointer */
            return true;
        }
    }
    return false;                      /* *where is left untouched */
}`,
      lang: 'c',
      steps: [
        {
          ask: 'The caller wants the result in `const uint8_t *hit`. What does it pass as the last argument, and why that type?',
          md: 'It passes `&hit`, which has type `const uint8_t **`. To change a caller\'s `T`, a function needs a `T *`, and here `T` is `const uint8_t *`. So the call is `find_marker(rx, 4, 0x55, &hit)`, with `hit` set to `NULL` beforehand.',
        },
        {
          ask: 'At which index does the loop stop, and what value is stored through `where`?',
          md: '`buf[0]` is `0x7E`, `buf[1]` is `0x01`, `buf[2]` is `0x55`: a match at `i = 2`. `&buf[2]` is the address of that byte, `0x2000_0102`, and `*where = ...` stores it into `hit` in the caller\'s frame.',
        },
        {
          ask: 'What does the caller read through `hit` afterwards?',
          md: '`*hit` reads the byte at `0x2000_0102`, which is `0x55`. The pointer refers into `rx` itself, so it stays valid exactly as long as `rx` does.',
        },
        {
          ask: 'Now search for `0x99`. What is in `hit` after the call, and what must the caller do before using it?',
          md: 'No byte matches, so the function returns `false` without writing through `where`, and `hit` still holds `NULL`. The caller must test the return value before dereferencing `hit`. On many Cortex-M parts, reading through `NULL` returns whatever is at address 0 without any fault, so a missing check would quietly hand the parser wrong data.',
        },
      ],
      takeaway:
        'An out parameter for a pointer is a pointer to a pointer. Write through it only on success, and have the caller check the return value before it uses the result.',
    },
    {
      t: 'predict',
      q: 'What does this program print?',
      code: C`
void reset(uint32_t value) { value = 0; }
void clear(uint32_t *value) { *value = 0; }

int main(void)
{
    uint32_t a = 42, b = 42;
    reset(a);
    clear(&b);
    printf("%u %u\n", a, b);
}`,
      choices: [
        {
          t: '42 0',
          ok: true,
          why: '`reset` zeroes its own copy of 42, and that copy is thrown away when it returns. `clear` receives the address of `b` and stores 0 there.',
        },
        {
          t: '0 0',
          why: 'This assumes arguments are passed by reference, the way objects are in Java or Python. C copies the value of every argument, including the 42.',
        },
        {
          t: '42 42',
          why: "`clear` doesn't change its local pointer. It writes through it, and that write lands in `main`'s `b`.",
        },
        {
          t: '0 42',
          why: 'Look at which function was given an address. Only that one can reach a variable in `main`.',
        },
      ],
      reveal:
        'C only has pass-by-value. When you want "pass by reference" you do it by hand: you pass the value of an address.',
    },
    clab({
      title: 'Read: follow the pointers',
      prompt: `**Predict first.** Draw three boxes for \`level\`, \`other\` and \`p\`, and update them line by line. Write down the five lines of output, then run the program.`,
      readOnly: true,
      starter: C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint16_t level = 100;
    uint16_t *p = &level;

    *p = *p + 5;
    printf("%d\n", level);

    uint16_t copy = *p;
    copy++;
    printf("%d %d\n", level, copy);

    uint16_t other = 7;
    p = &other;
    *p = 9;
    printf("%d %d\n", level, other);

    uint16_t **pp = &p;
    **pp = 11;
    *pp = &level;
    *p = 1;
    printf("%d %d\n", level, other);

    printf("%d %d\n", (int)sizeof(*p), (int)sizeof(p));
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint16_t level = 100;
    uint16_t *p = &level;

    *p = *p + 5;
    printf("%d\n", level);

    uint16_t copy = *p;
    copy++;
    printf("%d %d\n", level, copy);

    uint16_t other = 7;
    p = &other;
    *p = 9;
    printf("%d %d\n", level, other);

    uint16_t **pp = &p;
    **pp = 11;
    *pp = &level;
    *p = 1;
    printf("%d %d\n", level, other);

    printf("%d %d\n", (int)sizeof(*p), (int)sizeof(p));
    return 0;
}
`,
      tests: [{ name: 'output', stdout: '105\n105 106\n105 9\n1 11\n2 4\n' }],
      hints: [
        '`copy = *p` copies the *value* found through the pointer. After that, `copy` has no connection to `level`.',
        '`**pp = 11` follows two arrows: `pp` → `p` → whatever `p` points at right now. Which variable is that?',
        '`*pp = &level` changes `p` itself, so the following `*p = 1` writes to `level`.',
      ],
      explain: `\`*p\` on the left of \`=\` writes to the pointed-to object, on the right it reads it. Re-aiming \`p\` (\`p = &other\`) changes nothing in either variable. \`pp\` holds the address of \`p\`, so \`*pp\` *is* \`p\`. The last line: the thing \`p\` points at is 2 bytes, the pointer is 4 bytes on a 32-bit machine.`,
    }),
    clab({
      title: 'Write: return two results through out parameters',
      prompt: `Implement \`divmod\`. It divides \`a\` by \`b\` and stores the quotient in \`*q\` and the remainder in \`*r\`.

- Return \`true\` on success.
- If \`b\` is 0, or either pointer is \`NULL\`, return \`false\` and **write nothing** through the pointers.

\`main\` is already written and must not need changes.`,
      starter: C`
#include <stdbool.h>
#include <stddef.h>
#include <stdio.h>

static bool divmod(int a, int b, int *q, int *r)
{
    /* TODO: validate, then store the quotient in *q and the remainder in *r */
    return false;
}

static void show(int a, int b)
{
    int q = -1, r = -1;
    bool ok = divmod(a, b, &q, &r);
    printf("%d / %d: ok=%d q=%d r=%d\n", a, b, ok, q, r);
}

int main(void)
{
    show(17, 5);
    show(100, 10);
    show(7, 0);
    int only = -1;
    printf("null q: ok=%d\n", divmod(8, 2, NULL, &only));
    bool ok = divmod(8, 2, &only, NULL);     /* a separate statement: argument order is unspecified */
    printf("null r: ok=%d only=%d\n", ok, only);
    return 0;
}
`,
      solution: C`
#include <stdbool.h>
#include <stddef.h>
#include <stdio.h>

static bool divmod(int a, int b, int *q, int *r)
{
    if (b == 0 || q == NULL || r == NULL) {
        return false;
    }
    *q = a / b;
    *r = a % b;
    return true;
}

static void show(int a, int b)
{
    int q = -1, r = -1;
    bool ok = divmod(a, b, &q, &r);
    printf("%d / %d: ok=%d q=%d r=%d\n", a, b, ok, q, r);
}

int main(void)
{
    show(17, 5);
    show(100, 10);
    show(7, 0);
    int only = -1;
    printf("null q: ok=%d\n", divmod(8, 2, NULL, &only));
    bool ok = divmod(8, 2, &only, NULL);     /* a separate statement: argument order is unspecified */
    printf("null r: ok=%d only=%d\n", ok, only);
    return 0;
}
`,
      tests: [
        {
          name: 'results, divide by zero and NULL handling',
          stdout:
            '17 / 5: ok=1 q=3 r=2\n100 / 10: ok=1 q=10 r=0\n7 / 0: ok=0 q=-1 r=-1\nnull q: ok=0\nnull r: ok=0 only=-1\n',
        },
      ],
      hints: [
        'What does the caller see if the function stores `*q` and only then discovers that `r` is NULL? In what order must the checks and the stores come?',
        "Do every check before the first store. Inside the function `q` is an address; `*q = a / b;` stores into the caller's variable.",
        'The whole body is one `if` with three conditions joined by `||`, two stores, and `return true;`.',
      ],
      explain: `Validate, then commit. The \`7 / 0\` line shows \`q\` and \`r\` still at −1: a failed call left the caller's variables alone. The last line needs both NULL checks to happen before any store, otherwise \`only\` would have been overwritten with 4. Integer division by zero is undefined behaviour in C (so is \`INT_MIN / -1\`, whose result does not fit), and on a Cortex-M it can raise a UsageFault if the divide-by-zero trap is enabled. The last call is made in its own statement on purpose: written as \`printf("…", divmod(8, 2, &only, NULL), only)\`, the compiler would be free to read \`only\` before or after the call.`,
    }),
    clab({
      title: 'Debug: the cursor that does not move',
      prompt: `\`read_number\` parses a decimal number from a string and is supposed to leave the caller's cursor on the first character after it, so that three calls read three numbers from \`"12,345,6"\`. It prints \`12 12 12\`.

Fix it so that the output is \`12 345 6\`. You will need to change the function's parameter type and how \`main\` calls it.`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

static uint32_t read_number(const char *cursor)
{
    uint32_t value = 0;
    while (*cursor >= '0' && *cursor <= '9') {
        value = value * 10 + (uint32_t)(*cursor - '0');
        cursor++;
    }
    return value;
}

int main(void)
{
    const char *p = "12,345,6";

    uint32_t a = read_number(p);
    if (*p == ',') p++;
    uint32_t b = read_number(p);
    if (*p == ',') p++;
    uint32_t c = read_number(p);

    printf("%u %u %u\n", a, b, c);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

static uint32_t read_number(const char **cursor)
{
    uint32_t value = 0;
    const char *s = *cursor;
    while (*s >= '0' && *s <= '9') {
        value = value * 10 + (uint32_t)(*s - '0');
        s++;
    }
    *cursor = s;
    return value;
}

int main(void)
{
    const char *p = "12,345,6";

    uint32_t a = read_number(&p);
    if (*p == ',') p++;
    uint32_t b = read_number(&p);
    if (*p == ',') p++;
    uint32_t c = read_number(&p);

    printf("%u %u %u\n", a, b, c);
    return 0;
}
`,
      tests: [{ name: 'three numbers are parsed', stdout: '12 345 6\n' }],
      hints: [
        "Which variable does `cursor++` change: `main`'s `p`, or something else? Check by printing `*p` in `main` right after the first call.",
        "`cursor++` inside the function advances a *copy* of `p`. The caller's `p` still points at the `1`.",
        "To change a caller's `int` you pass `int *`. To change a caller's `const char *` you pass a pointer to it: `const char **`. Inside the function, `*cursor` is the caller's pointer and `**cursor` is the current character. Copy `*cursor` to a local, walk the local, then store it back with `*cursor = s;`.",
      ],
      explain: `Pointers are passed by value like everything else. The fix is one more level of indirection: the function receives the address of the caller's cursor and stores the advanced position through it. Working on a local copy and writing back once is easier to read than \`(**cursor)\` everywhere. Standard-library \`strtoul(str, &end, 10)\` uses the same pattern.`,
    }),
    {
      t: 'exercise',
      prompt:
        'A function is declared `void log_frame(const uint8_t *const frame, size_t len);`. State which of these lines inside the function compile, and why: (a) `frame[0] = 0;` (b) `frame++;` (c) `uint8_t first = frame[0];` (d) `const uint8_t *q = frame + 1;`',
      hints: [
        'Split the declaration at the `*`. What sits to the left describes the thing pointed at, and what sits to the right describes the pointer itself.',
        "`const uint8_t` on the left means the bytes are read-only through this pointer. `*const` on the right means the pointer variable can't be re-aimed. Now test each line against those two facts.",
      ],
      solution:
        "(a) doesn't compile, because the pointed-to bytes are `const`. (b) doesn't compile, because the pointer itself is `const`. (c) compiles, because reading is always allowed. (d) compiles, because it creates a *new* pointer: `frame` isn't modified, and `q` keeps the promise not to write to the bytes.",
    },
    `## A harder case: who owns the memory?

A pointer tells you where something is. It tells you nothing about **how long it stays there**.

Think about a function that formats a device ID into a local \`char buf[16]\` and returns \`buf\`. The address it
returns is in a stack frame, and that frame no longer exists once the function returns. The next function call reuses
those bytes.

The caller is now holding a **dangling pointer**: a pointer to an object that has stopped existing. The string it
prints depends on what ran in between.

You'll fix exactly this bug in the allocation lesson. For now, pick up the habit that prevents it: for every pointer,
be able to name the object it points at and say when that object stops existing.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Which of these functions returns a pointer that the caller can still use safely after the call returns?',
          kind: 'code',
          choices: [
            {
              t: '`char *fmt(char *out) { /* fill out */ return out; }`',
              ok: true,
              why: "The pointer refers to the caller's own buffer, which exists for as long as the caller keeps it. The function only borrowed it.",
            },
            {
              t: '`char *fmt(void) { char buf[16]; /* fill */ return buf; }`',
              why: '`buf` lives in the function\'s stack frame, and that frame ends when the function returns. The caller is left holding a dangling pointer.',
            },
            {
              t: '`int *last(int v) { return &v; }`',
              why: 'A parameter is a local copy that lives in the function\'s frame, so its address stops being valid on return like any other local.',
            },
            {
              t: '`char *fmt(void) { char *p; /* fill p */ return p; }`',
              why: 'An uninitialised pointer refers to no object at all, so there is nothing whose lifetime you could name, and the writes through it land at a random address.',
            },
          ],
        },
      ],
    },
    {
      t: 'refs',
      items: [
        {
          title: 'C11 draft N1570 §6.5.3.2 (address and indirection operators), §6.3.2.3 (pointers)',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
        {
          title: 'SEI CERT C: EXP34-C. Do not dereference null pointers',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/EXP34-C.+Do+not+dereference+null+pointers',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'On a 32-bit MCU, what is `sizeof(p)` for `uint8_t *p` and for `uint64_t *p`?',
      kind: 'concept',
      choices: [
        {
          t: '4 and 4',
          ok: true,
          why: 'A pointer stores an address, and every address on this machine is 32 bits, whatever type it points to.',
        },
        {
          t: '1 and 8',
          why: 'Those are the sizes of the objects pointed at, which is what `sizeof(*p)` gives you. The question asks about the pointers themselves.',
        },
        {
          t: '8 and 8',
          why: "That's what you'd get on a 64-bit PC. Pointer size follows the address width of the target.",
        },
        {
          t: '4 and 8',
          why: "The pointed-to type changes how many bytes a dereference touches. It doesn't change how many bytes the address itself needs.",
        },
      ],
    },
    {
      q: 'What is wrong with this code?',
      code: C`
void get_temperature(int16_t *out);

void task(void)
{
    int16_t *t;
    get_temperature(t);
}`,
      kind: 'code',
      choices: [
        {
          t: '`t` was never given an address, so the write lands somewhere arbitrary',
          ok: true,
          why: 'The code declares a pointer but never creates an `int16_t` object for it to point at. It should be `int16_t t; get_temperature(&t);`.',
        },
        {
          t: 'The call should pass `*t`, the object the pointer refers to',
          why: '`*t` would read an `int16_t` through the uninitialised pointer, and then pass a value where the function expects an address.',
        },
        {
          t: 'Out parameters must be declared `const` so the callee cannot misuse them',
          why: '`const` on the pointed-to type would forbid the write, and that write is the whole reason an out parameter exists.',
        },
        {
          t: 'Nothing; the argument type matches the parameter, so the call is correct',
          why: "The types do match, and that's why the compiler accepts it. A correct type doesn't make the address inside the pointer valid.",
        },
      ],
    },
    {
      q: 'Firmware on a Cortex-M device reads `cfg->baud` where `cfg` is NULL and `baud` is the first field. The device does not crash. What is the most likely explanation?',
      kind: 'arch',
      choices: [
        {
          t: 'Address 0 is readable on that chip (flash or the vector table), so the read returns what is stored there',
          ok: true,
          why: "There's no operating system to unmap page zero. The read succeeds and returns the first word of the vector table.",
        },
        {
          t: 'The compiler inserts a null check and substitutes a default value for the missing field',
          why: "C compilers don't insert run-time checks on pointer dereferences. If anything, the optimiser removes checks it considers redundant.",
        },
        {
          t: 'NULL is not address 0 on Arm, so the pointer refers to an ordinary variable',
          why: 'On all mainstream embedded toolchains the null pointer is represented as address 0.',
        },
        {
          t: 'The C standard defines reads through NULL to return 0',
          why: 'The C standard defines no result at all for this. What you get is whatever is stored at physical address 0.',
        },
      ],
    },
    {
      q: 'A driver function only reads the buffer it is given. Which prototype is best?',
      kind: 'concept',
      choices: [
        {
          t: '`void spi_send(const uint8_t *data, size_t len);`',
          ok: true,
          why: "The compiler now enforces that the function can't modify the caller's data, and callers can pass constant tables stored in flash.",
        },
        {
          t: '`void spi_send(uint8_t *const data, size_t len);`',
          why: "This makes the function's local pointer variable unchangeable, which is of no interest to the caller. The function can still write to the buffer.",
        },
        {
          t: '`void spi_send(uint8_t *data, size_t len);`',
          why: 'It works, but a caller holding `const` data needs a cast to use it, and nothing stops the function scribbling on the buffer.',
        },
        {
          t: '`void spi_send(uint8_t data[], const size_t len);`',
          why: 'An array parameter is a pointer under another spelling, so the buffer is still writable. And `const` on `len`, which is passed by value, protects nothing the caller cares about.',
        },
      ],
    },
    {
      q: "Why does a function that must advance the caller's `char *cursor` take a `char **`?",
      kind: 'concept',
      choices: [
        {
          t: 'Because the cursor is passed by value; changing it requires its address',
          ok: true,
          why: "It's the same rule as for any other variable: to modify a caller's `T`, the function receives a `T *`. Here `T` is `char *`.",
        },
        {
          t: 'Because a string is a two-dimensional array of characters, which needs two stars',
          why: "A C string is a one-dimensional run of bytes ending in 0. The second `*` is there to reach the caller's pointer variable.",
        },
        {
          t: 'Because `char *` parameters are read-only inside the called function',
          why: "Nothing is read-only here. The function can freely change its own copy. The trouble is that it's only a copy.",
        },
        {
          t: 'To avoid copying the whole string each time the function is called',
          why: 'Passing a `char *` already avoids copying the characters. Only the 4-byte address is copied either way.',
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ lesson 3 */
const ptrArith: Lesson = {
  id: 'ec-pointer-arithmetic',
  title: 'Pointer arithmetic and arrays',
  minutes: 65,
  summary: `Adding to a pointer moves it by whole elements. An array is contiguous memory with no length attached, so keeping every access inside the bounds is your job.`,
  skills: ['ec-pointer-arith', 'ec-bounds'],
  blocks: [
    `## Why array bounds are your job

In the last lesson a pointer reached one object. Most of the data a driver handles comes in runs: a received frame, a
block of samples, a string. In C each of those is an array, and an array is a run of elements in memory with no length
stored alongside it. The language reaches each element with pointer arithmetic, and nothing checks the bounds at run
time.

So if your code gets a length wrong, it reads or writes the wrong bytes, and usually no error is reported. Here's an
example. This checksum routine gives the right answer for a 4-byte test frame on a 32-bit MCU. With 64-byte frames it
covers only the first four bytes, so corruption in the other sixty goes undetected:`,
    code(
      C`
uint32_t checksum(const uint8_t *data)
{
    uint32_t sum = 0;
    for (size_t i = 0; i < sizeof(data); i++) sum += data[i];
    return sum;
}
`,
      'pseudo',
      {
        caption: 'Whatever the frame length, this always sums exactly 4 bytes on a 32-bit MCU (8 on a 64-bit PC).',
      },
    ),
    `To see why, you need three things, and we'll take them in order: what an array is in C, what happens to it when you
pass it to a function, and what \`sizeof\` measures.

## How arrays and pointers fit together

### An array is elements side by side

\`uint32_t samples[4];\` reserves 16 consecutive bytes. That's four 4-byte elements with nothing between them and
**nothing stored alongside**: no length field, no type tag, no bounds.

When you write \`samples[i]\`, the compiler turns it into "address of the array plus \`i\` × 4".

### Pointer arithmetic is scaled by the element size

That "× 4" is the key to pointer arithmetic. Adding an integer to a pointer moves it by that many **elements**, not
that many bytes. The compiler multiplies by \`sizeof\` of the pointed-to type for you:

| Expression | \`p\` is \`uint8_t *\` at 0x2000_0100 | \`p\` is \`uint32_t *\` at 0x2000_0100 |
|---|---|---|
| \`p + 1\` | 0x2000_0101 | 0x2000_0104 |
| \`p + 3\` | 0x2000_0103 | 0x2000_010C |
| \`p++\` | advances 1 byte | advances 4 bytes |

Subtraction and comparison work in elements too. Subtracting two pointers into the same array gives the number of
elements between them. Comparing them (\`p < end\`) is how loops walk a buffer.

### Indexing is pointer arithmetic

By definition, \`a[i]\` means \`*(a + i)\`. The two spellings generate identical code, so which one you write is a
question of what reads best. Use indexing when you're thinking in positions, and a moving pointer when you're thinking
in "the next byte".

### Arrays decay to pointers

In almost every expression, the name of an array is converted to a pointer to its first element. This conversion is
called **decay**. The case that matters most is that **an array passed to a function arrives as a pointer**. The
parameter \`const uint8_t data[]\` is exactly the same as \`const uint8_t *data\`. The length is lost on the way in.

Now we can explain the checksum bug from the start of the lesson. The compiler evaluates \`sizeof\` from the *type* of
its operand:

- \`sizeof(frame)\`, where \`frame\` is declared \`uint8_t frame[64]\` in the same scope, is 64.
- \`sizeof(data)\`, where \`data\` is a pointer parameter, is the size of a pointer, which is 4.

So the loop ran four times because a pointer is four bytes, and the frame length never came into it. That's why
**every function that takes a buffer also takes its length**.

When you do have a real array in scope, the idiom for its element count is \`sizeof(arr) / sizeof(arr[0])\`.

The next program shows both ways of walking a buffer, with the length passed in:`,
    code(
      C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static uint32_t sum_indexed(const uint8_t *data, size_t len)
{
    uint32_t sum = 0;
    for (size_t i = 0; i < len; i++) {
        sum += data[i];
    }
    return sum;
}

static uint32_t sum_walking(const uint8_t *data, size_t len)
{
    uint32_t sum = 0;
    const uint8_t *end = data + len;      /* one past the last element */
    while (data < end) {
        sum += *data++;
    }
    return sum;
}

int main(void)
{
    uint8_t  frame[10] = { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 };
    uint32_t words[4]  = { 10, 20, 30, 40 };
    uint32_t *wp = words;

    printf("%u %u\n", (unsigned)sum_indexed(frame, sizeof(frame)),
                      (unsigned)sum_walking(frame, sizeof(frame)));
    printf("elements=%zu\n", sizeof(words) / sizeof(words[0]));
    printf("byte distance of wp+1: %d\n", (int)((char *)(wp + 1) - (char *)wp));
    printf("%u %u %u\n", (unsigned)words[2], (unsigned)*(words + 2), (unsigned)2[words]);
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'This prints "55 55", "elements=4", "byte distance of wp+1: 4", "30 30 30". Both sum functions agree, and all three spellings of the third element give 30.',
        explain: [
          {
            lines: '17',
            md: '`data + len` points one element past the end. C lets you *form* this address and compare against it, but you must not dereference it.',
          },
          {
            lines: '19',
            md: '`*data++` reads the byte at the current address, then advances the pointer by one element. On a Cortex-M this is a single load instruction with post-increment.',
          },
          {
            lines: '33',
            md: 'Casting both pointers to `char *` makes the subtraction count in bytes, and it shows that one `uint32_t` step is 4 bytes.',
          },
          {
            lines: '34',
            md: "`2[words]` is `*(2 + words)`. It's legal and you should never write it. It's here only to show you that indexing is addition.",
          },
        ],
      },
    ),
    {
      t: 'figure',
      caption:
        'The same starting address, two pointer types. Each cell is one byte, labelled with the low three hex digits of its address (0x2000_0100 to 0x2000_010F). A uint8_t pointer steps one cell; a uint32_t pointer steps one bracket of four.',
      svg: `<svg viewBox="0 0 720 220" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
<defs><marker id="ec3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<text x="40" y="20" fill="currentColor">uint8_t *p moves 1 byte per step</text>
<g fill="currentColor" text-anchor="middle">
<text x="60" y="46">p</text>
<text x="100" y="46">p+1</text>
<text x="180" y="46">p+3</text>
</g>
<g stroke="var(--sig1)" stroke-width="1.5">
<line x1="60" y1="52" x2="60" y2="68" marker-end="url(#ec3-arrow)"/>
<line x1="100" y1="52" x2="100" y2="68" marker-end="url(#ec3-arrow)"/>
<line x1="180" y1="52" x2="180" y2="68" marker-end="url(#ec3-arrow)"/>
</g>
<g fill="var(--surface)" stroke="currentColor">
<rect x="40" y="70" width="40" height="36"/><rect x="80" y="70" width="40" height="36"/><rect x="120" y="70" width="40" height="36"/><rect x="160" y="70" width="40" height="36"/>
<rect x="200" y="70" width="40" height="36"/><rect x="240" y="70" width="40" height="36"/><rect x="280" y="70" width="40" height="36"/><rect x="320" y="70" width="40" height="36"/>
<rect x="360" y="70" width="40" height="36"/><rect x="400" y="70" width="40" height="36"/><rect x="440" y="70" width="40" height="36"/><rect x="480" y="70" width="40" height="36"/>
<rect x="520" y="70" width="40" height="36"/><rect x="560" y="70" width="40" height="36"/><rect x="600" y="70" width="40" height="36"/><rect x="640" y="70" width="40" height="36"/>
</g>
<g fill="currentColor" text-anchor="middle" font-size="13">
<text x="60" y="93">100</text><text x="100" y="93">101</text><text x="140" y="93">102</text><text x="180" y="93">103</text>
<text x="220" y="93">104</text><text x="260" y="93">105</text><text x="300" y="93">106</text><text x="340" y="93">107</text>
<text x="380" y="93">108</text><text x="420" y="93">109</text><text x="460" y="93">10A</text><text x="500" y="93">10B</text>
<text x="540" y="93">10C</text><text x="580" y="93">10D</text><text x="620" y="93">10E</text><text x="660" y="93">10F</text>
</g>
<g fill="none" stroke="var(--copper)" stroke-width="2">
<path d="M43 112 v10 h154 v-10"/><path d="M203 112 v10 h154 v-10"/><path d="M363 112 v10 h154 v-10"/><path d="M523 112 v10 h154 v-10"/>
</g>
<g stroke="var(--copper)" stroke-width="1.5">
<line x1="60" y1="150" x2="60" y2="130" marker-end="url(#ec3-arrow)"/>
<line x1="220" y1="150" x2="220" y2="130" marker-end="url(#ec3-arrow)"/>
<line x1="540" y1="150" x2="540" y2="130" marker-end="url(#ec3-arrow)"/>
</g>
<g fill="currentColor" text-anchor="middle">
<text x="60" y="168">p</text>
<text x="220" y="168">p+1</text>
<text x="540" y="168">p+3</text>
</g>
<text x="40" y="205" fill="currentColor">uint32_t *p moves 4 bytes per step</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: '`uint16_t samples[20]` starts at `0x2000_0200`. A loop bound is set with `const uint16_t *end = samples + 20;`. Which address does `end` hold?',
          kind: 'code',
          choices: [
            {
              t: '0x2000_0228',
              ok: true,
              why: 'Twenty elements of 2 bytes move the pointer by 40 bytes, which is `0x28`. `end` is the one-past-the-end address, which the loop compares against and never dereferences.',
            },
            {
              t: '0x2000_0226',
              why: 'That is the address of the last element, `samples[19]`. Adding the full element count goes one step further.',
            },
            {
              t: '0x2000_0214',
              why: 'That adds 20 bytes. Pointer arithmetic counts in elements of the pointed-to type, and each element here is 2 bytes.',
            },
            {
              t: '0x2000_0250',
              why: 'That would be right for 4-byte elements. Check the size of the type this pointer refers to.',
            },
          ],
        },
      ],
    },
    `## On hardware: there is no bounds check

So what happens when \`buf[i]\` runs with \`i\` too large? The CPU computes the address and performs the access, exactly
as it would for a valid index. What it hits depends on what's at that address:

- Another variable that the linker placed next to the buffer, or the next field of the same struct. It is silently changed.
- For a local array, the saved registers and return address of the current function. That's how a stack overflow turns into a jump to the wrong place.
- An address that maps to nothing. The bus reports an error and the core takes a fault exception (HardFault or BusFault on Cortex-M, a load/store access fault on RISC-V).

The first two are far more common than the third, and they're the ones that give you no sign anything went wrong.
Bench-MCU models this faithfully: its memory is a flat byte array, and an out-of-range write lands on whatever is next.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Off by one',
      md: `An array of \`N\` elements has valid indices \`0\` to \`N − 1\`. The loop \`for (i = 0; i <= N; i++)\` performs
\`N + 1\` iterations, and the last one touches one element past the end. The safe shape is always \`i < N\`.

For strings, remember the terminating zero byte. A 7-character name needs an 8-byte array.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A serial number has 12 characters. The code declares `char sn[12];` and copies the string in, including its terminator. Which byte does the copy write out of bounds?',
          kind: 'code',
          choices: [
            {
              t: '`sn[12]`, which receives the terminator',
              ok: true,
              why: 'Twelve characters fill `sn[0]` to `sn[11]`, and the terminating zero needs a thirteenth byte. It lands on whatever the compiler placed after the array.',
            },
            {
              t: 'None, because the terminator takes the last slot',
              why: 'The last slot, `sn[11]`, already holds the twelfth character. An array has no spare byte beyond its declared size.',
            },
            {
              t: '`sn[11]`, the last character written',
              why: 'Valid indices for 12 elements run from 0 to 11, so `sn[11]` is inside the array.',
            },
            {
              t: '`sn[13]`, two bytes past the end',
              why: 'Count the bytes: 12 characters plus one terminator is 13 bytes, which occupy indices 0 to 12.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Testing buffer code without corrupting a board',
      md: `On a board, an out-of-bounds write changes whatever sits next to the buffer: another variable, a saved return
address, or a value that controls an output. Nothing reports it, and the board may carry on in a wrong state.

- Test code that walks buffers on your PC first, where a sanitizer catches the bad access at the moment it happens. The defensive C lesson shows the flags (\`-fsanitize=address,undefined\`).
- Test the edge lengths on purpose: 0, 1, exactly full, and one more than full.
- Only then run it on a development board, with anything that can move or heat disconnected until the code has run cleanly.`,
    },
    {
      t: 'predict',
      q: 'On a 32-bit little-endian MCU, `uint16_t *p` points at address `0x2000_0010`. After `p += 3;`, what address does it hold?',
      choices: [
        {
          t: '0x2000_0016',
          ok: true,
          why: 'The pointer moves three elements of 2 bytes each, so the address goes up by 6: 0x10 + 3 × 2 = 0x16.',
        },
        {
          t: '0x2000_0013',
          why: 'That adds 3 bytes. Pointer arithmetic counts in elements of the pointed-to type, and a `uint16_t` is 2 bytes.',
        },
        {
          t: '0x2000_001C',
          why: 'That would be right for a 4-byte element such as `uint32_t`. Check the size of the type this pointer refers to.',
        },
        {
          t: '0x2000_0040',
          why: "Adding to a pointer doesn't shift or multiply the address itself. Only the offset you add is scaled.",
        },
      ],
      reveal:
        'This scaling is why casting a pointer to a different type changes what `+ 1` means. When you need to work byte by byte, you do it through a `uint8_t *`.',
    },
    clab({
      title: 'Read: steps, sizes and bytes',
      prompt: `**Predict first.** Bench-MCU is little-endian with 4-byte pointers. Write down the seven lines, then run.`,
      readOnly: true,
      starter: C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint32_t words[4] = { 0x11111111u, 0x22222222u, 0x33333333u, 0x44434241u };
    uint32_t *wp = words;
    uint8_t  *bp = (uint8_t *)words;

    printf("%d\n", (int)((uint8_t *)(wp + 1) - (uint8_t *)wp));
    printf("%d\n", (int)((bp + 1) - bp));
    printf("%X\n", *(wp + 2));
    printf("%d\n", words[3] == *(words + 3));
    printf("%c%c%c\n", bp[12], bp[13], bp[14]);
    printf("%d %d\n", (int)sizeof(words), (int)sizeof(wp));
    printf("%d\n", (int)(&words[3] - &words[0]));
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint32_t words[4] = { 0x11111111u, 0x22222222u, 0x33333333u, 0x44434241u };
    uint32_t *wp = words;
    uint8_t  *bp = (uint8_t *)words;

    printf("%d\n", (int)((uint8_t *)(wp + 1) - (uint8_t *)wp));
    printf("%d\n", (int)((bp + 1) - bp));
    printf("%X\n", *(wp + 2));
    printf("%d\n", words[3] == *(words + 3));
    printf("%c%c%c\n", bp[12], bp[13], bp[14]);
    printf("%d %d\n", (int)sizeof(words), (int)sizeof(wp));
    printf("%d\n", (int)(&words[3] - &words[0]));
    return 0;
}
`,
      tests: [{ name: 'output', stdout: '4\n1\n33333333\n1\nABC\n16 4\n3\n' }],
      hints: [
        'Lines 1 and 2 ask how many *bytes* one step of each pointer type covers.',
        '`bp[12]` is the first byte of `words[3]`. On a little-endian machine the least significant byte of `0x44434241` is stored first. 0x41 is ASCII `A`.',
        'Subtracting two `uint32_t *` values gives a count of elements, not bytes.',
      ],
      explain: `One step of a \`uint32_t *\` is 4 bytes, of a \`uint8_t *\` 1 byte. \`*(wp + 2)\` is \`words[2]\`. Bytes 12, 13, 14 are 0x41, 0x42, 0x43 because the low byte comes first in memory. \`sizeof(words)\` sees the array type (16 bytes); \`sizeof(wp)\` sees a pointer (4). The pointer difference is 3 elements.`,
    }),
    clab({
      title: 'Debug: sizeof of a pointer',
      prompt: `This is the checksum from the start of the lesson. It should print \`55\` and \`300\`. Run it, explain both wrong numbers, then fix the function's interface and its callers.`,
      starter: C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static uint32_t checksum(const uint8_t *data)
{
    uint32_t sum = 0;
    for (size_t i = 0; i < sizeof(data); i++) {
        sum += data[i];
    }
    return sum;
}

int main(void)
{
    uint8_t frame[10] = { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 };
    uint8_t tiny[3]   = { 100, 100, 100 };

    printf("%u\n", checksum(frame));
    printf("%u\n", checksum(tiny));
    return 0;
}
`,
      solution: C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static uint32_t checksum(const uint8_t *data, size_t len)
{
    uint32_t sum = 0;
    for (size_t i = 0; i < len; i++) {
        sum += data[i];
    }
    return sum;
}

int main(void)
{
    uint8_t frame[10] = { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 };
    uint8_t tiny[3]   = { 100, 100, 100 };

    printf("%u\n", checksum(frame, sizeof(frame)));
    printf("%u\n", checksum(tiny, sizeof(tiny)));
    return 0;
}
`,
      tests: [{ name: 'checksums cover the whole buffer and nothing more', stdout: '55\n300\n' }],
      hints: [
        'Inside `checksum`, what is the type of `data`? What does `sizeof` return for that type on this machine?',
        'For `frame` only 1+2+3+4 is summed. For `tiny` the loop reads a fourth byte that belongs to something else.',
        'Add a `size_t len` parameter and pass `sizeof(frame)` from `main`, where `frame` is still an array.',
      ],
      explain: `\`sizeof(data)\` is the size of a pointer: 4. The first call under-reads (10 instead of 55), the second over-reads one byte past a 3-byte array, so its result depends on what the compiler placed next to \`tiny\`. \`sizeof\` knows an array's size only in the scope where the array is declared. GCC warns about this pattern with \`-Wsizeof-pointer-memaccess\` / \`-Wsizeof-array-argument\` in some forms, but not in all.`,
    }),
    clab({
      title: 'Debug: one byte too many',
      prompt: `A user record stores a name and an access level. After \`clear_name\` and \`set_name\`, the access level that was set to 3 reads back as 0. No code assigns to \`access_level\` after the first line of \`main\`.

Find the write that goes out of bounds and fix it, without changing the struct. Expected output:

\`user=dana level=3\`
\`user=root level=9\`
\`size=9\``,
      starter: C`
#include <stdint.h>
#include <stdio.h>

#define NAME_LEN 8

typedef struct {
    char    name[NAME_LEN];
    uint8_t access_level;
} user_t;

static void clear_name(user_t *u)
{
    for (int i = 0; i <= NAME_LEN; i++) {
        u->name[i] = 0;
    }
}

static void set_name(user_t *u, const char *s)
{
    int i = 0;
    while (s[i] != 0 && i < NAME_LEN - 1) {
        u->name[i] = s[i];
        i++;
    }
    u->name[i] = 0;
}

int main(void)
{
    static user_t users[2];
    users[0].access_level = 3;
    users[1].access_level = 9;
    set_name(&users[1], "root");

    clear_name(&users[0]);
    set_name(&users[0], "dana");

    printf("user=%s level=%d\n", users[0].name, users[0].access_level);
    printf("user=%s level=%d\n", users[1].name, users[1].access_level);
    printf("size=%d\n", (int)sizeof(user_t));
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

#define NAME_LEN 8

typedef struct {
    char    name[NAME_LEN];
    uint8_t access_level;
} user_t;

static void clear_name(user_t *u)
{
    for (int i = 0; i < NAME_LEN; i++) {
        u->name[i] = 0;
    }
}

static void set_name(user_t *u, const char *s)
{
    int i = 0;
    while (s[i] != 0 && i < NAME_LEN - 1) {
        u->name[i] = s[i];
        i++;
    }
    u->name[i] = 0;
}

int main(void)
{
    static user_t users[2];
    users[0].access_level = 3;
    users[1].access_level = 9;
    set_name(&users[1], "root");

    clear_name(&users[0]);
    set_name(&users[0], "dana");

    printf("user=%s level=%d\n", users[0].name, users[0].access_level);
    printf("user=%s level=%d\n", users[1].name, users[1].access_level);
    printf("size=%d\n", (int)sizeof(user_t));
    return 0;
}
`,
      tests: [
        {
          name: 'the neighbouring field and the next record survive, layout unchanged',
          stdout: 'user=dana level=3\nuser=root level=9\nsize=9\n',
        },
      ],
      hints: [
        'Nothing assigns to `access_level`, so some other write must be landing on its byte. Which byte of the struct holds `access_level`, counted from the start of the struct?',
        'Count the iterations of the loop in `clear_name`. The last one uses `i == 8`.',
        '`<=` must be `<`. `name[8]` does not exist; that address is `access_level`.',
      ],
      explain: `\`name[8]\` is one past the end of an 8-element array, and the next byte of the struct is \`access_level\`. Nothing in the language or the CPU objects. Moving \`access_level\` in front of the name, or making the array one byte longer, does not fix the loop: the stray write then lands on the next record in the array, or the record grows and every stored copy of it changes size. That is why the test also prints the second record and \`sizeof\`. Here the overflow wrote a 0, lowering a privilege level; had it written attacker-controlled data, it would raise one. That is the whole mechanism of a buffer overflow, and the security section builds on it.`,
    }),
    clab({
      title: 'Write: search a buffer with a moving pointer',
      prompt: `Implement \`find_byte\`. It returns a pointer to the first byte equal to \`value\` among the \`n\` bytes starting at \`buf\`, or \`NULL\` if there is none. It must never read \`buf[n]\` or beyond.

\`main\` uses it to locate the \`0x7E\` frame markers in a received buffer.`,
      starter: C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static const uint8_t *find_byte(const uint8_t *buf, size_t n, uint8_t value)
{
    /* TODO */
    return NULL;
}

static void report(const uint8_t *base, const uint8_t *hit)
{
    if (hit == NULL) {
        printf("none\n");
    } else {
        printf("offset %d\n", (int)(hit - base));
    }
}

int main(void)
{
    static const uint8_t rx[6] = { 0x10, 0x20, 0x7E, 0x30, 0x7E, 0x99 };

    const uint8_t *first = find_byte(rx, 5, 0x7E);
    report(rx, first);

    if (first != NULL) {
        size_t remaining = 5 - (size_t)(first + 1 - rx);
        report(rx, find_byte(first + 1, remaining, 0x7E));
    }

    report(rx, find_byte(rx, 5, 0x99));   /* 0x99 is at index 5: outside the 5 bytes */
    report(rx, find_byte(rx, 2, 0x7E));
    report(rx, find_byte(rx, 0, 0x10));
    return 0;
}
`,
      solution: C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static const uint8_t *find_byte(const uint8_t *buf, size_t n, uint8_t value)
{
    const uint8_t *end = buf + n;
    while (buf < end) {
        if (*buf == value) {
            return buf;
        }
        buf++;
    }
    return NULL;
}

static void report(const uint8_t *base, const uint8_t *hit)
{
    if (hit == NULL) {
        printf("none\n");
    } else {
        printf("offset %d\n", (int)(hit - base));
    }
}

int main(void)
{
    static const uint8_t rx[6] = { 0x10, 0x20, 0x7E, 0x30, 0x7E, 0x99 };

    const uint8_t *first = find_byte(rx, 5, 0x7E);
    report(rx, first);

    if (first != NULL) {
        size_t remaining = 5 - (size_t)(first + 1 - rx);
        report(rx, find_byte(first + 1, remaining, 0x7E));
    }

    report(rx, find_byte(rx, 5, 0x99));   /* 0x99 is at index 5: outside the 5 bytes */
    report(rx, find_byte(rx, 2, 0x7E));
    report(rx, find_byte(rx, 0, 0x10));
    return 0;
}
`,
      tests: [{ name: 'finds markers and respects the length', stdout: 'offset 2\noffset 4\nnone\nnone\nnone\n' }],
      hints: [
        'What is the address of the first byte you are *not* allowed to read? Can you compute it once, before the loop, and compare the moving pointer against it?',
        '`end = buf + n` is that address; loop while `buf < end`. Inside the loop compare `*buf` with `value`; return `buf` itself on a match, otherwise `buf++`.',
        'If the loop finishes, nothing matched within `n` bytes: return `NULL`. With `n == 0` the loop body must not run at all.',
      ],
      explain: `The function returns an address inside the caller's buffer, and the caller turns it back into an offset by pointer subtraction. The third call proves the bound is honoured: the value is physically present at index 5, but the caller said only 5 bytes are valid. A receive routine that searched past the valid length would be parsing stale data from an earlier frame.`,
    }),
    {
      t: 'worked',
      title: 'Is there room for the payload?',
      problem:
        'A receive routine holds `len = 10` valid bytes in `rx`, which for this example starts at `0x2000_0400`. A marker byte was found at offset 7, so `p = rx + 7`. The protocol says 4 payload bytes follow the marker. Using only pointer arithmetic, decide whether the routine may read them. Then repeat for a marker at offset 3.',
      steps: [
        {
          ask: 'Which address is the first one the routine must not read?',
          md: '`end = rx + len` = `0x2000_0400` + 10 = `0x2000_040A`. Every valid byte lies below it.',
        },
        {
          ask: 'Where does the payload start, and how many valid bytes are left from there?',
          md: 'It starts at `p + 1` = `0x2000_0408`. `end - (p + 1)` counts the elements between the two pointers: `0x40A` − `0x408` = 2 bytes.',
        },
        {
          ask: 'May the routine read the 4 payload bytes?',
          md: 'No. 2 is less than 4, so a 4-byte read would take 2 bytes from beyond the valid data, left over from an earlier frame or belonging to something else. The routine should wait for more data or drop the frame.',
        },
        {
          ask: 'What changes with the marker at offset 3?',
          md: '`p + 1` = `0x2000_0404`, and `end - (p + 1)` = 6. That is at least 4, so the payload is bytes 4 to 7, all inside the 10 valid bytes.',
        },
      ],
      takeaway:
        'Compute `end` once, then compare the space left, `end - start`, with what you need before you read. That subtraction uses only addresses you already trust, so no received value can push the check out of range.',
    },
    insertLab,
    {
      t: 'exercise',
      prompt:
        'A function receives `uint8_t *rx` and `size_t len`, and must interpret the 4 bytes starting at offset `off` as a field. Write the condition that rejects every `off` for which the read would go out of bounds. Be careful: `off` and `len` are both `size_t`.',
      hints: [
        "The condition you'd probably write first is `off + 4 <= len`. What happens to `off + 4` when `off` is close to the maximum `size_t`?",
        'Moving the 4 to the other side gives `len - 4`, and that is dangerous too. If `len` is 2, the unsigned subtraction wraps to a huge number.',
        'So check two things separately, and put them in an order where the first test makes the subtraction in the second one safe.',
      ],
      solution:
        "`if (len < 4 || off > len - 4) { reject; }`. The first test makes `len - 4` safe to compute. The second test then compares without any addition that could wrap. The tempting `off + 4 > len` wraps for `off = 0xFFFFFFFE` (the sum is 2), so it lets the read through. We'll come back to this in the defensive C lesson.",
      answer: {
        type: 'text',
        accept: [
          '.*len\\s*<\\s*4\\s*\\)?\\s*\\|\\|.*off\\s*>\\s*\\(?\\s*len\\s*-\\s*4.*',
          '.*off\\s*>=?\\s*len\\s*\\)?\\s*\\|\\|.*len\\s*-\\s*off\\s*<\\s*4.*',
          '.*len\\s*<\\s*4\\s*\\)?\\s*\\|\\|.*len\\s*-\\s*4\\s*\\)?\\s*<\\s*off.*',
        ],
        nudge:
          'Type the whole reject condition, two tests joined by `||`. Look for a form that subtracts from `len` only after checking that the subtraction cannot wrap, and never adds to `off`.',
      },
    },
    `## A harder case: two-dimensional data and type-changing casts

The scaling rule carries over to arrays of arrays. Say a display driver holds a frame buffer \`uint8_t fb[64][128]\`
(64 rows of 128 bytes). \`fb[r]\` is itself an array of 128 bytes. So \`fb + 1\` advances by a whole row of 128 bytes,
while \`fb[0] + 1\` advances by one byte. It's the same rule both times, and only the element type changed.

The rule also explains a real hazard. Suppose you cast \`uint8_t *rx\` to \`uint32_t *\` to "read a word at offset 1".
That changes the step size, and it also creates a pointer that may not be suitably aligned for a 4-byte load. Whether
that works depends on the CPU. The alignment lesson shows you what happens and what to write instead.`,
    {
      t: 'check',
      questions: [
        {
          q: '`uint8_t *rx` holds `0x2000_0001`. What address does `(uint32_t *)rx + 1` hold?',
          kind: 'code',
          choices: [
            {
              t: '0x2000_0005',
              ok: true,
              why: 'The cast binds tighter than `+`, so the addition is done on a `uint32_t *` and moves 4 bytes. The result is also misaligned for a 4-byte load, which is the hazard the alignment lesson takes up.',
            },
            {
              t: '0x2000_0002',
              why: 'That is `rx + 1` with no cast. Here the pointer already has the new type when 1 is added.',
            },
            {
              t: '0x2000_0004',
              why: 'Pointer arithmetic does not round to a multiple of the element size. It adds exactly one element, 4 bytes, to the address it starts from.',
            },
            {
              t: '0x2000_0008',
              why: 'That adds two 4-byte steps. Only one element is added here.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Finding a pixel, and refusing one that is off-screen',
      problem:
        'A display driver keeps `uint8_t fb[64][128]` (64 rows of 128 bytes), and for this example the linker placed it at `0x2000_1000`. A drawing routine receives a row `r` and a column `c` from the text layout code. Work out the address of `fb[3][10]`, then decide what `set_pixel` must check before it writes.',
      steps: [
        {
          ask: 'How far does one step of `fb` move, and how far does one step of `fb[0]` move?',
          md: '`fb` decays to a pointer to a whole row of 128 bytes, so `fb + 1` is `0x2000_1080`. `fb[0]` decays to a pointer to `uint8_t`, so `fb[0] + 1` is `0x2000_1001`.',
        },
        {
          ask: 'What is the address of `fb[3][10]`?',
          md: 'Three whole rows, then ten bytes: 3 × 128 + 10 = 394 bytes, which is `0x18A`. The address is `0x2000_1000` + `0x18A` = `0x2000_118A`.',
        },
        {
          ask: 'Where does the buffer end?',
          md: '64 × 128 = 8192 bytes, which is `0x2000`. The last valid byte, `fb[63][127]`, is at `0x2000_2FFF`, and `0x2000_3000` is one past the end.',
        },
        {
          ask: 'A layout bug asks for row 64, column 0. Where would `fb[64][0] = 1` write, and what check stops it?',
          md: 'It computes 64 × 128 = 8192 bytes past the start, `0x2000_3000`, outside the array, so it would overwrite whatever the linker placed next. With `r` and `c` held as `size_t`, the test `if (r >= 64 || c >= 128) return;` before the write rejects every out-of-range pixel, including a negative value that was converted to a huge unsigned one.',
        },
      ],
      takeaway:
        'In a 2-D array each index is scaled by the size of what it selects: a row for the first index, a byte here for the second. Check each index against its own dimension before writing, because a stray pixel write corrupts memory without any error.',
    },
    {
      t: 'refs',
      items: [
        {
          title:
            'C11 draft N1570 §6.5.6 (additive operators), §6.3.2.1 (array-to-pointer conversion), §6.5.2.1 (subscripting)',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
        {
          title: 'SEI CERT C: ARR30-C. Do not form or use out-of-bounds pointers or array subscripts',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/ARR30-C.+Do+not+form+or+use+out-of-bounds+pointers+or+array+subscripts',
        },
        {
          title: 'SEI CERT C: ARR01-C. Do not apply the sizeof operator to a pointer when taking the size of an array',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/ARR01-C.+Do+not+apply+the+sizeof+operator+to+a+pointer+when+taking+the+size+of+an+array',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'What does this print on a 32-bit MCU?',
      code: C`
void show(uint16_t table[8])
{
    printf("%d\n", (int)sizeof(table));
}`,
      kind: 'code',
      choices: [
        {
          t: '4',
          ok: true,
          why: 'The compiler adjusts an array parameter to a pointer and ignores the `8`. A pointer is 4 bytes on this target.',
        },
        {
          t: '16',
          why: "That's the size of a real `uint16_t[8]` array. A parameter declared with array syntax isn't a real array, so `sizeof` measures something smaller.",
        },
        {
          t: '8',
          why: "You'd get 8 from the element count or from a 64-bit pointer size, and neither applies on this target.",
        },
        {
          t: '2',
          why: "That would be `sizeof(table[0])`, the size of one element. `sizeof(table)` isn't asking about an element.",
        },
      ],
    },
    {
      q: '`uint32_t *p` holds `0x2000_0000`. Which expression reads the byte at address `0x2000_0005`?',
      kind: 'code',
      choices: [
        {
          t: '`*((uint8_t *)p + 5)`',
          ok: true,
          why: 'The cast to a byte pointer happens first, so `+ 5` advances 5 bytes. The dereference then reads one byte.',
        },
        {
          t: '`*(uint8_t *)(p + 5)`',
          why: 'Here `+ 5` is applied while the pointer is still a `uint32_t *`, so it moves 20 bytes before the cast happens.',
        },
        {
          t: '`*(p + 5)`',
          why: 'This advances five 4-byte elements and reads a whole 32-bit word at `0x2000_0014`.',
        },
        { t: '`p[1] >> 5`', why: "A shift moves bits within a value. It doesn't select a byte by its address." },
      ],
    },
    {
      q: 'A local `char cmd[16]` is filled by a loop that runs while `i <= 16`. On a typical MCU, what is the most likely immediate effect of the final iteration?',
      kind: 'arch',
      choices: [
        {
          t: 'A byte next to the array on the stack is overwritten, with no error',
          ok: true,
          why: 'The CPU performs the store at `cmd + 16`. That address is valid RAM, and it belongs to another local or a saved register.',
        },
        {
          t: 'The CPU raises a bounds-check exception when the index reaches 16',
          why: "The generated code carries no bounds information, and mainstream MCU cores don't have an exception like that for ordinary RAM.",
        },
        {
          t: 'The compiler refuses to compile a loop that can run past the array',
          why: 'The index is a run-time value. At best, some compilers warn in simple cases with optimisation enabled.',
        },
        {
          t: 'The write is ignored because the array is already full',
          why: 'An array has no "full" state. A store instruction to a RAM address always stores.',
        },
      ],
    },
    {
      q: 'Why is `const uint8_t *end = buf + len;` followed by `while (p < end)` a valid loop bound, even though `end` points outside the array?',
      kind: 'concept',
      choices: [
        {
          t: 'C permits forming and comparing a one-past-the-end pointer, but not dereferencing it',
          ok: true,
          why: 'The standard explicitly allows the one-past-the-end address, and this loop idiom is the reason it does.',
        },
        {
          t: 'Because reading one element past the end is harmless on a microcontroller',
          why: 'Reading that element is undefined behaviour. The loop is correct only because it never dereferences `end`.',
        },
        {
          t: 'Because every array has a hidden terminator element after the last one, like a string',
          why: 'Only string literals get a terminating zero. An ordinary array has nothing after its last element that belongs to it.',
        },
        {
          t: 'It is not valid; it works only by accident on common compilers',
          why: 'This is one of the few guarantees the standard makes about addresses outside an object, so no accident is involved.',
        },
      ],
    },
    {
      q: 'A function needs the number of elements in `static const uint16_t lut[] = {…};` defined in the same file. Which is correct?',
      kind: 'code',
      choices: [
        {
          t: '`sizeof(lut) / sizeof(lut[0])`',
          ok: true,
          why: 'In the scope where `lut` is an array, `sizeof(lut)` is its total size in bytes. Dividing by the size of one element gives the count.',
        },
        {
          t: '`sizeof(lut)`',
          why: "That's the size in bytes. With 2-byte elements it's twice the element count, so a loop using it would run off the end.",
        },
        {
          t: '`strlen(lut)`',
          why: '`strlen` counts bytes up to the first zero byte in a `char` string. A lookup table may contain zeros, or none at all.',
        },
        {
          t: '`sizeof(lut) / sizeof(&lut[0])`',
          why: 'Taking the address of the first element gives you a pointer, so the divisor is the pointer size and not the element size.',
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ lesson 4 */
const bitwise: Lesson = {
  id: 'ec-bitwise',
  title: 'Bitwise operations',
  minutes: 50,
  summary: `How to use AND, OR, XOR, NOT and shifts on fixed-width values, the traps that come with signed operands, and how to read hexadecimal without a calculator.`,
  skills: ['ec-bitwise-ops', 'ec-hex-fluency'],
  blocks: [
    `## Why firmware works on individual bits

Hardware is described bit by bit. The Bench-MCU register \`GPIO_OUT\` controls sixteen pins with one 32-bit number:
bit 0 drives pin 0, bit 5 drives pin 5. A UART status register packs "transmitter ready", "byte available" and
"overrun" into bits 0, 1 and 2.

To work with registers like these you need to read and change individual bits of an integer, and that's what the
**bitwise operators** do.

Could you get by with ordinary arithmetic? No. Say you add 32 to turn on pin 5. That works once, but as soon as the bit
is already set, the addition gives the wrong result.

## Hexadecimal: the notation that shows the bits

Before the operators, you need a way to write bit patterns that you can read. One hex digit is exactly four bits, so a
32-bit register is eight hex digits, and you can see each group of four pins at a glance.

Memorise these sixteen patterns. Everything else follows from them.

| Hex | Binary | Hex | Binary | Hex | Binary | Hex | Binary |
|---|---|---|---|---|---|---|---|
| 0 | 0000 | 4 | 0100 | 8 | 1000 | C | 1100 |
| 1 | 0001 | 5 | 0101 | 9 | 1001 | D | 1101 |
| 2 | 0010 | 6 | 0110 | A | 1010 | E | 1110 |
| 3 | 0011 | 7 | 0111 | B | 1011 | F | 1111 |

Single bits are worth knowing by sight: bit 0 = \`0x01\`, bit 4 = \`0x10\`, bit 5 = \`0x20\`, bit 7 = \`0x80\`, bit 8 = \`0x100\`,
bit 15 = \`0x8000\`, bit 31 = \`0x8000_0000\`.

For any other bit *n*, you can work the value out in two steps. The hex digit is at position \`n / 4\` from the right
(counting from 0), and that digit's value is \`1 << (n % 4)\`, which is 1, 2, 4 or 8.

## The six operators

Now the operators themselves. The first four each act on every bit position independently, and the two shifts move
the whole pattern left or right.

| Operator | Name | Each result bit is 1 when… | Used to |
|---|---|---|---|
| \`a & b\` | AND | both bits are 1 | keep selected bits, zero the rest; test a bit |
| \`a | b\` | OR | at least one bit is 1 | force selected bits to 1 |
| \`a ^ b\` | XOR | the bits differ | flip selected bits; compare |
| \`~a\` | NOT | the bit is 0 | build the inverse of a mask |
| \`a << n\` | left shift | (bits move, so no per-bit rule) | move a value up to a bit position; multiply by 2ⁿ |
| \`a >> n\` | right shift | (bits move, so no per-bit rule) | bring a field down to bit 0; divide unsigned by 2ⁿ |

Don't confuse these with the logical operators \`&&\`, \`||\` and \`!\`. Those treat each operand as one true/false
value. So \`0x04 & 0x01\` is 0, because the two values share no bits, while \`0x04 && 0x01\` is 1, because both are
non-zero.

You'll almost always use these operators with a **mask**: a constant with 1s in the positions you care about.
\`1u << n\` is the mask for bit *n*, and \`0xFu << 4\` is the mask for the four bits 4 to 7.

Here's each operator applied to one byte, with the bits written out in the comments:`,
    code(
      C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint8_t a = 0xA5;                      /* 1010 0101 */

    printf("%02X\n", a & 0x0F);            /* 0000 0101  keep low nibble   */
    printf("%02X\n", a | 0x0F);            /* 1010 1111  set low nibble    */
    printf("%02X\n", a ^ 0xFF);            /* 0101 1010  flip every bit    */
    printf("%02X\n", (uint8_t)(a << 4));   /* 0101 0000  top nibble lost   */
    printf("%02X\n", a >> 4);              /* 0000 1010  high nibble down  */
    printf("%X\n", (unsigned)~a);          /* NOT happens at int width     */
    printf("%02X\n", (uint8_t)~a);         /* 0101 1010  after truncation  */
    printf("%d\n", (a & 0x04) != 0);       /* is bit 2 set?                */
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'This prints 05, AF, 5A, 50, 0A, FFFFFF5A, 5A, 1. The sixth value is the one to look at: it has far more than eight bits set.',
        explain: [
          {
            lines: '11',
            md: '`a << 4` is computed as `int`, and the result is `0xA50`. The cast to `uint8_t` keeps the low byte. Without the cast, `%02X` would print `A50`.',
          },
          {
            lines: '13',
            md: '`a` is promoted to the `int` value `0x000000A5` *before* `~` is applied, so all 24 upper bits become 1. This matters whenever you compare `~x` with an 8-bit or 16-bit value.',
          },
          {
            lines: '15',
            md: 'AND with a single-bit mask gives either 0 or the mask value (here 4). It never gives 1. Compare the result with `!= 0` to get a clean true/false.',
          },
        ],
      },
    ),
    {
      t: 'figure',
      caption:
        'Reading GPIO_OUT = 0x0000_0020 by hex digit: each digit covers four bits, and bit 5 sits in the digit for bits 7:4, where it is worth 2.',
      svg: `<svg viewBox="0 0 720 215" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
<g fill="var(--muted)" text-anchor="middle" font-size="13">
<text x="80" y="28">31:28</text><text x="160" y="28">27:24</text><text x="240" y="28">23:20</text><text x="320" y="28">19:16</text>
<text x="400" y="28">15:12</text><text x="480" y="28">11:8</text><text x="560" y="28">7:4</text><text x="640" y="28">3:0</text>
</g>
<g fill="var(--surface)" stroke="currentColor">
<rect x="40" y="38" width="80" height="40"/><rect x="120" y="38" width="80" height="40"/><rect x="200" y="38" width="80" height="40"/><rect x="280" y="38" width="80" height="40"/>
<rect x="360" y="38" width="80" height="40"/><rect x="440" y="38" width="80" height="40"/><rect x="600" y="38" width="80" height="40"/>
</g>
<rect x="520" y="38" width="80" height="40" fill="var(--surface)" stroke="var(--copper)" stroke-width="2"/>
<g fill="currentColor" text-anchor="middle">
<text x="80" y="63">0</text><text x="160" y="63">0</text><text x="240" y="63">0</text><text x="320" y="63">0</text>
<text x="400" y="63">0</text><text x="480" y="63">0</text><text x="560" y="63">2</text><text x="640" y="63">0</text>
</g>
<g stroke="var(--muted)" stroke-dasharray="4 4">
<line x1="520" y1="78" x2="460" y2="118"/>
<line x1="600" y1="78" x2="660" y2="118"/>
</g>
<g fill="var(--surface)" stroke="currentColor">
<rect x="460" y="118" width="50" height="36"/><rect x="510" y="118" width="50" height="36"/><rect x="610" y="118" width="50" height="36"/>
</g>
<rect x="560" y="118" width="50" height="36" fill="var(--surface)" stroke="var(--ok)" stroke-width="2"/>
<g fill="currentColor" text-anchor="middle">
<text x="485" y="141">0</text><text x="535" y="141">0</text><text x="585" y="141">1</text><text x="635" y="141">0</text>
</g>
<g fill="var(--muted)" text-anchor="middle" font-size="13">
<text x="485" y="176">bit 7</text><text x="535" y="176">bit 6</text><text x="585" y="176">bit 5</text><text x="635" y="176">bit 4</text>
</g>
<g fill="currentColor">
<text x="40" y="130">GPIO_OUT = 0x0000_0020</text>
<text x="40" y="160">bit 5: digit 5 / 4 = 1 from the right</text>
<text x="40" y="190">digit value: 1 &lt;&lt; (5 % 4) = 2</text>
</g>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: '`uint8_t ctrl = 0x2C;` What does `ctrl` hold after `ctrl = (uint8_t)(ctrl & ~(1u << 3));`?',
          kind: 'code',
          choices: [
            {
              t: '0x24',
              ok: true,
              why: '`0x2C` is `0010 1100`, and bit 3 is the 1 worth 8. `~(1u << 3)` has every bit set except bit 3, so the AND clears that one bit and keeps the rest: `0010 0100`.',
            },
            {
              t: '0x2C',
              why: 'This assumes bit 3 was already clear. Write `0x2C` in binary and look at the digit worth 8.',
            },
            {
              t: '0x08',
              why: 'That keeps only bit 3, which is what an AND with the mask itself would do. The `~` inverts the mask first.',
            },
            {
              t: '0xF7',
              why: 'That is the inverted mask on its own, truncated to 8 bits. The AND combines it with the value in `ctrl`.',
            },
          ],
        },
      ],
    },
    `## Shifts: three rules that prevent undefined behaviour

Shifts are where the integer rules from the first lesson come back. Three rules keep you out of trouble:

1. **Shift unsigned values.** Right-shifting a negative signed value is implementation-defined (GCC and Clang copy the sign bit, which is called an *arithmetic* shift). Left-shifting a negative value is undefined behaviour. So is left-shifting a non-negative signed value when the mathematical result doesn't fit in the type, and that includes moving a 1 into the sign bit (C11 §6.5.7).
2. **The shift count must be non-negative and less than the width of the promoted left operand.** \`x << 32\` on a 32-bit \`x\` is undefined. It is not zero (a Cortex-M and an x86 give different answers for it). The usual victim is a computed mask such as \`(1u << nbits) - 1\` when \`nbits\` can be 32.
3. **The literal \`1\` is a signed \`int\`.** \`1 << 31\` moves a 1 into the sign bit, which is undefined behaviour. Write \`1u << 31\`. In mask definitions, always put the \`u\` suffix: \`(1u << n)\`.

Promotion adds a fourth trap that is harder to spot: a \`uint8_t\` operand is promoted to **signed** \`int\` before the
shift happens. The next program shows the casts that avoid it.`,
    code(
      C`
#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint8_t  msb = 0x80;
    uint32_t ok  = (uint32_t)msb << 24;         /* unsigned shift: 0x80000000   */
    uint64_t good = (uint64_t)msb << 24;        /* widen first                  */
    int32_t  neg = -8;

    printf("%08" PRIX32 "\n", ok);
    printf("%016" PRIX64 "\n", good);
    printf("%d\n", neg >> 1);                   /* implementation-defined: GCC gives -4 */
    printf("%" PRIX32 "\n", (uint32_t)neg >> 28); /* logical shift of the bit pattern  */
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'This prints 80000000, 0000000080000000, -4, F. If you wrote it without the casts, `msb << 24` would be a signed-int shift into the sign bit, and assigning that negative int to a uint64_t gives FFFFFFFF80000000.',
        explain: [
          {
            lines: '8',
            md: 'The cast makes the left operand a 32-bit unsigned value before the shift. Bit 7 can then move to bit 31 without touching a sign bit.',
          },
          {
            lines: '14',
            md: 'An arithmetic right shift keeps the sign: `1111…1000` becomes `1111…1100`. The C standard lets a compiler choose a logical shift instead. GCC documents that it sign-extends.',
          },
          {
            lines: '15',
            md: 'After the cast to unsigned, zeros are shifted in from the left. Only the top four bits are left, and they are all 1.',
          },
        ],
      },
    ),
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Precedence: == binds tighter than &',
      md: `\`if (status & 0x04 == 0x04)\` doesn't test bit 2. The compiler parses it as \`status & (0x04 == 0x04)\`, which is
\`status & 1\`.

Shifts have a similar problem. They bind tighter than \`&\` but looser than \`+\`, so \`x & 0xF0 >> 4\` is
\`x & 0x0F\`, and \`1 << n + 1\` is \`1 << (n + 1)\`.

The fix is to parenthesise every bitwise sub-expression. \`-Wall\` includes \`-Wparentheses\`, which reports the first
form.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A register field is 3 bits wide and its lowest bit is bit 4. Which expression is the mask for the field?',
          kind: 'code',
          choices: [
            {
              t: '`((1u << 3) - 1u) << 4`',
              ok: true,
              why: '`(1u << 3) - 1u` is `0x7`, three 1 bits. Shifting them up by 4 places them at bits 6:4, which gives `0x70`.',
            },
            {
              t: '`(1u << 3) << 4`',
              why: 'That is a single bit, `0x80`. Subtracting 1 from a power of two is the step that turns it into a run of 1s.',
            },
            {
              t: '`(1u << (3 + 4)) - 1u`',
              why: 'That gives `0x7F`, every bit from 0 to 6. The run of 1s has to start at the lowest bit of the field.',
            },
            {
              t: '`0x7u >> 4`',
              why: 'A right shift moves bits down, and here all three fall off, leaving 0. The field sits above bit 0, so its mask has to move up.',
            },
          ],
        },
      ],
    },
    {
      t: 'predict',
      q: 'A status byte holds `0x5C`. What is `(status >> 2) & 0x07`?',
      choices: [
        {
          t: '7',
          ok: true,
          why: '`0x5C` is `0101 1100`. Shifted right by 2 it becomes `0001 0111`, and the low three bits of that are `111`.',
        },
        {
          t: '4',
          why: "That's `0x5C & 0x07` without the shift. The parentheses make the shift happen first.",
        },
        {
          t: '0x17',
          why: "That's the value after the shift alone. The AND then discards everything above bit 2.",
        },
        {
          t: '0x1C',
          why: "You'd get that by masking with `0x1C` in place. That leaves the field at its original position, when the expression moves it down to bit 0.",
        },
      ],
      reveal:
        "Shift-then-mask pulls a multi-bit field out as a small number. You'll use it on real registers in the next lesson.",
    },
    clab({
      title: 'Read: operators at int width',
      prompt: `**Predict first.** Write each value in binary if it helps. Nine lines; note which ones are affected by promotion to \`int\`.`,
      readOnly: true,
      starter: C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint8_t a = 0x3C;
    uint8_t b = 0x0F;

    printf("%02X\n", a & b);
    printf("%02X\n", a | b);
    printf("%02X\n", a ^ b);
    printf("%X\n", ~b);
    printf("%02X\n", (uint8_t)~b);
    printf("%X\n", a << 4);
    printf("%02X\n", (uint8_t)(a << 4));
    printf("%X\n", 1u << 31);
    printf("%X\n", 0x80000000u >> 31);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint8_t a = 0x3C;
    uint8_t b = 0x0F;

    printf("%02X\n", a & b);
    printf("%02X\n", a | b);
    printf("%02X\n", a ^ b);
    printf("%X\n", ~b);
    printf("%02X\n", (uint8_t)~b);
    printf("%X\n", a << 4);
    printf("%02X\n", (uint8_t)(a << 4));
    printf("%X\n", 1u << 31);
    printf("%X\n", 0x80000000u >> 31);
    return 0;
}
`,
      tests: [{ name: 'output', stdout: '0C\n3F\n33\nFFFFFFF0\nF0\n3C0\nC0\n80000000\n1\n' }],
      hints: [
        '`0x3C` is `0011 1100` and `0x0F` is `0000 1111`. Line the bits up in columns.',
        '`~b` is applied after `b` has been promoted to a 32-bit `int`. How many 1 bits does the result have?',
        '`a << 4` is also an `int`: nothing falls off the top until you cast back to 8 bits.',
      ],
      explain: `AND keeps the overlap (\`0C\`), OR the union (\`3F\`), XOR the difference (\`33\`). \`~b\` is \`0xFFFFFFF0\` because the operand was widened first; the cast recovers \`F0\`. \`a << 4\` is \`0x3C0\` as an \`int\`, \`C0\` as a byte. The last two lines show bit 31 reached safely with an unsigned operand.`,
    }),
    clab({
      title: 'Write: count and reverse bits',
      prompt: `Implement two small bit utilities using only bitwise operators and loops.

- \`popcount32(x)\` returns the number of 1 bits in \`x\`. (UART parity and Hamming distance are built on this.)
- \`reverse8(x)\` returns \`x\` with its bit order reversed: bit 0 becomes bit 7, bit 1 becomes bit 6, and so on. (Needed when a device sends least-significant-bit first.)`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

static int popcount32(uint32_t x)
{
    /* TODO */
    return 0;
}

static uint8_t reverse8(uint8_t x)
{
    /* TODO */
    return x;
}

int main(void)
{
    printf("%d %d %d %d\n", popcount32(0), popcount32(0x80000001u),
           popcount32(0xFFu), popcount32(0xFFFFFFFFu));
    printf("%02X %02X %02X %02X\n", reverse8(0x01), reverse8(0xF0),
           reverse8(0xA6), reverse8(0xFF));
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

static int popcount32(uint32_t x)
{
    int count = 0;
    while (x != 0) {
        count += (int)(x & 1u);
        x >>= 1;
    }
    return count;
}

static uint8_t reverse8(uint8_t x)
{
    uint8_t out = 0;
    for (int i = 0; i < 8; i++) {
        out = (uint8_t)(out << 1);
        out |= (uint8_t)(x & 1u);
        x >>= 1;
    }
    return out;
}

int main(void)
{
    printf("%d %d %d %d\n", popcount32(0), popcount32(0x80000001u),
           popcount32(0xFFu), popcount32(0xFFFFFFFFu));
    printf("%02X %02X %02X %02X\n", reverse8(0x01), reverse8(0xF0),
           reverse8(0xA6), reverse8(0xFF));
    return 0;
}
`,
      tests: [{ name: 'popcount and bit reversal', stdout: '0 2 8 32\n80 0F 65 FF\n' }],
      hints: [
        'Which expression gives you only the lowest bit of `x`, and which operation brings the next bit down into that position? For the reversal: if you take bits from the bottom of `x`, at which end of the result must each one be inserted?',
        '`x & 1u` is the lowest bit; `x >>= 1` discards it and brings the next one down. For `popcount32`, loop while `x != 0`, adding the low bit each time. Because `x` is unsigned, zeros shift in at the top and the loop ends.',
        'For `reverse8`, run exactly 8 times: shift `out` left by one, OR in the low bit of `x`, shift `x` right by one.',
      ],
      explain: `Both functions consume the input from the bottom with \`& 1\` and \`>> 1\`. \`reverse8\` builds its output from the other end, so the first bit taken ends up at the top after eight left shifts. The loop in \`popcount32\` terminates only because \`x\` is unsigned: with a negative signed value and an arithmetic shift, 1s would be shifted in for ever.`,
    }),
    clab({
      title: 'Debug: the status decoder',
      prompt: `A sensor returns one status byte: bit 2 is an error flag and bits 5:4 hold a 2-bit mode number. \`decode\` prints wrong results for most inputs although every constant is correct.

Expected output:

\`error mode=2\`, \`ok mode=1\`, \`error mode=3\`, \`ok mode=0\` (one per line).`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

#define ST_ERROR      0x04u
#define ST_MODE_MASK  0x30u
#define ST_MODE_SHIFT 4

static void decode(uint8_t status)
{
    if (status & ST_ERROR == ST_ERROR) {
        printf("error ");
    } else {
        printf("ok ");
    }

    uint8_t mode = status & ST_MODE_MASK >> ST_MODE_SHIFT;
    printf("mode=%d\n", mode);
}

int main(void)
{
    decode(0x24);
    decode(0x11);
    decode(0x35);
    decode(0x01);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

#define ST_ERROR      0x04u
#define ST_MODE_MASK  0x30u
#define ST_MODE_SHIFT 4

static void decode(uint8_t status)
{
    if ((status & ST_ERROR) == ST_ERROR) {
        printf("error ");
    } else {
        printf("ok ");
    }

    uint8_t mode = (uint8_t)((status & ST_MODE_MASK) >> ST_MODE_SHIFT);
    printf("mode=%d\n", mode);
}

int main(void)
{
    decode(0x24);
    decode(0x11);
    decode(0x35);
    decode(0x01);
    return 0;
}
`,
      tests: [{ name: 'flag and field are decoded', stdout: 'error mode=2\nok mode=1\nerror mode=3\nok mode=0\n' }],
      hints: [
        'Where does the compiler put the implied parentheses in `status & ST_ERROR == ST_ERROR` and in `status & ST_MODE_MASK >> ST_MODE_SHIFT`? Look up the precedence of `==`, `>>` and `&` before answering.',
        '`==` and `>>` both bind tighter than `&`. The `if` is really `status & (ST_ERROR == ST_ERROR)`, i.e. `status & 1`: it tests bit 0.',
        'The mode line is really `status & (0x30 >> 4)`, i.e. `status & 3`. Write `(status & ST_MODE_MASK) >> ST_MODE_SHIFT`.',
      ],
      explain: `Two precedence bugs. The flag test examined bit 0 instead of bit 2, and the field extraction masked the low two bits instead of bits 5:4. C's precedence for \`&\`, \`^\` and \`|\` is lower than for comparisons, a historical accident its designers later acknowledged. Parenthesise every mask operation and build with \`-Wall\`.`,
    }),
    {
      t: 'worked',
      title: 'Changing one field without touching its neighbours',
      problem:
        'A sensor configuration byte uses the same layout as the status decoder: bit 2 is a flag and bits 5:4 hold a 2-bit mode number. The byte currently reads `0x5D`. You need to set the mode to 2 while every other bit keeps its value. The field mask is `0x30` and its shift is 4.',
      code: C`
uint8_t old = 0x5D;
uint8_t upd = (uint8_t)((old & ~0x30u) | ((2u << 4) & 0x30u));
/* upd == 0x6D, and ((old ^ upd) & ~0x30u) == 0 */`,
      lang: 'c',
      steps: [
        {
          ask: 'What is the current mode?',
          md: '`0x5D` is `0101 1101`. `(0x5D & 0x30) >> 4` keeps `0001 0000` and moves it down to bit 0, so the mode is 1.',
        },
        {
          ask: 'How do you clear the field and leave every other bit alone?',
          md: 'AND with the inverted mask. `~0x30` has 1s everywhere except bits 5:4, so `0x5D & ~0x30` is `0100 1101`, which is `0x4D`.',
        },
        {
          ask: 'How do you put the new mode in?',
          md: 'Shift it to the field position and mask it, so that a value too large for 2 bits cannot spill into bit 6: `(2u << 4) & 0x30` = `0x20`. Then OR it in: `0x4D | 0x20` = `0x6D`, which is `0110 1101`.',
        },
        {
          ask: 'How can you confirm that nothing outside the field changed, before the byte goes to the device?',
          md: 'XOR the old and new values: `0x5D ^ 0x6D` = `0x30`. Every 1 in the result is a changed bit, and all of them lie inside the mask, so `((old ^ upd) & ~0x30u) == 0` holds. A 1 outside the mask would tell you the expression is wrong.',
        },
      ],
      takeaway:
        'Clear with `& ~mask`, insert with `| ((value << shift) & mask)`, and check with `((old ^ upd) & ~mask) == 0`. The check costs one line and catches a wrong mask before it reaches a bit you did not mean to change.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'A wrong mask changes real hardware',
      md: `On a device, each bit of a control byte or register does something: drives a pin, enables a block, selects a mode. A
mask that is one position off, or an \`=\` where you meant \`|=\`, changes bits that belong to something else, and the
hardware acts on them at once.

- Work the expression out on your PC first, starting from the value the register really holds, and print old, new and their XOR.
- Keep the XOR check from the example as an assertion in debug builds.
- Make the first write on a development board. Where the datasheet says the register reads back what was written, read it back and confirm that only the intended bits changed.`,
    },
    {
      t: 'exercise',
      prompt: 'Without a calculator: a 32-bit register reads `0x0000_A040`. Which bit numbers are set?',
      hints: [
        'Only the non-zero hex digits can contain set bits, so start by writing those in binary: `A` = 1010, `4` = 0100.',
        'Now place each digit. The rightmost digit covers bits 3:0, the next one bits 7:4, then 11:8, then 15:12.',
      ],
      solution:
        'The digit `4` is in the second position from the right (bits 7:4) and is `0100`, so bit 6 is set. The digit `A` is in the fourth position (bits 15:12) and is `1010`, so bits 15 and 13 are set. That gives the answer: bits 6, 13 and 15.',
      answer: {
        type: 'text',
        accept: ['^\\D*6\\D+13\\D+15\\D*$', '^\\D*15\\D+13\\D+6\\D*$'],
        nudge:
          'List three bit numbers. Convert each non-zero hex digit to four binary digits and count positions from 0 at the right.',
      },
    },
    `## A harder case: assembling a multi-byte value

Let's put shifts, OR and promotion together. A sensor sends a 24-bit reading as three bytes, most significant first,
and you want them in one \`uint32_t\`. The line most people write first is:

\`uint32_t v = (b[0] << 16) | (b[1] << 8) | b[2];\`

On an MCU with a **16-bit \`int\`** (an AVR, an MSP430), that line is wrong twice. Each byte is promoted to a 16-bit
\`int\` before its shift. So \`b[0] << 16\` shifts a 16-bit \`int\` by its full width, which is undefined, and
\`b[1] << 8\` can move a 1 into the sign bit.

The portable form casts each byte to the destination width *before* shifting:

\`uint32_t v = ((uint32_t)b[0] << 16) | ((uint32_t)b[1] << 8) | (uint32_t)b[2];\`

On a 32-bit MCU the version without casts happens to work for three bytes, and then fails for the fourth
(\`b[0] << 24\` with the top bit set). If you write the casts every time, the code is correct on both.`,
    {
      t: 'check',
      questions: [
        {
          q: 'A device sends a 16-bit value least significant byte first. The bytes arrive as `b[0] = 0x34` and `b[1] = 0x12`. Which expression gives `0x1234`?',
          kind: 'code',
          choices: [
            {
              t: '`(uint16_t)(b[0] | ((uint16_t)b[1] << 8))`',
              ok: true,
              why: 'The byte that arrived second is the high byte, so it moves up 8 bits. The first byte stays in the low 8 bits, and OR joins the two.',
            },
            {
              t: '`(uint16_t)(((uint16_t)b[0] << 8) | b[1])`',
              why: 'This treats the first byte as the high one, which is big-endian order. With these bytes it gives `0x3412`.',
            },
            {
              t: '`(uint16_t)(b[0] + ((uint16_t)b[1] << 4))`',
              why: 'A shift of 4 moves the byte only one hex digit up, so the two bytes overlap and the sum is `0x154`. A byte has to move a whole 8 bits.',
            },
            {
              t: '`(uint16_t)(b[1] & ((uint16_t)b[0] << 8))`',
              why: 'AND keeps only the bits set in both operands, and these two values share none, so the result is 0.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: "Sign-extending a 12-bit reading",
      problem:
        "A temperature sensor returns a 12-bit two's complement value in the low bits of a `uint16_t`, with the upper four bits 0. One reading is `raw = 0xF9C`. Convert it to an `int32_t` without relying on implementation-defined behaviour.",
      steps: [
        {
          ask: 'Is the reading negative?',
          md: "In a 12-bit two's complement number the sign bit is bit 11, mask `0x800`. `0xF9C` is `1111 1001 1100`, so bit 11 is 1 and the value is negative.",
        },
        {
          ask: 'What is the plain unsigned value of those 12 bits?',
          md: '`0xF9C` = 15 × 256 + 9 × 16 + 12 = 3840 + 144 + 12 = 3996.',
        },
        {
          ask: 'How do you turn that into the signed value?',
          md: "A 12-bit two's complement number with bit 11 set stands for its unsigned value minus 2¹² = 4096. So the reading is 3996 − 4096 = −100. In C: `int32_t t = (raw & 0x800u) ? (int32_t)raw - 4096 : (int32_t)raw;`, which uses only ordinary subtraction.",
        },
        {
          ask: 'Why not write `((int16_t)(raw << 4)) >> 4` instead?',
          md: 'That line depends on two things the lessons so far have flagged. Converting `0xF9C0`, which is out of range for `int16_t`, to that type is implementation-defined, and so is right-shifting the negative result. GCC gives −100, but the subtraction form gives −100 on every compiler.',
        },
      ],
      takeaway:
        'To sign-extend an n-bit field, test bit n − 1 and subtract 2ⁿ when it is set. Before a control loop acts on the result, compare it with the range the sensor can report, so a decoding mistake shows up as a rejected reading instead of a wrong action.',
    },
    {
      t: 'refs',
      items: [
        {
          title: 'C11 draft N1570 §6.5.7 (bitwise shift operators), §6.5.3.3 (unary ~), §6.5.10–6.5.12',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
        {
          title: 'GCC manual: integers implementation — right shift of negative values',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Integers-implementation.html',
        },
        {
          title:
            'SEI CERT C: INT34-C. Do not shift an expression by a negative number of bits or by greater than or equal to the number of bits that exist in the operand',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/INT34-C.+Do+not+shift+an+expression+by+a+negative+number+of+bits+or+by+greater+than+or+equal+to+the+number+of+bits+that+exist+in+the+operand',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Which expression is the mask for bits 11 down to 8 of a 32-bit register?',
      kind: 'code',
      choices: [
        {
          t: '`0xFu << 8`',
          ok: true,
          why: '`0xF` is four 1 bits. Shifting it up by 8 puts the lowest of them at bit 8, which gives `0x0000_0F00`.',
        },
        {
          t: '`0x8u << 11`',
          why: "That's a single bit, at position 14. A four-bit field needs four adjacent 1s.",
        },
        {
          t: '`0xFu << 11`',
          why: "The shift count is the position of the field's *lowest* bit. This mask covers bits 14:11.",
        },
        {
          t: '`(1u << 11) | (1u << 8)`',
          why: 'That sets only the two end bits, so bits 10 and 9 are left out of the mask.',
        },
      ],
    },
    {
      q: 'Why should a mask for bit 31 be written `1u << 31` rather than `1 << 31`?',
      kind: 'concept',
      choices: [
        {
          t: '`1` is a signed `int`, and shifting a 1 into its sign bit is undefined',
          ok: true,
          why: 'The unsigned literal has no sign bit, so every one of its 32 bit positions is an ordinary value bit and the shift is fully defined.',
        },
        {
          t: 'Because `1 << 31` evaluates to 0 when `int` is 32 bits wide',
          why: "On common compilers it produces the bit pattern you wanted, and that's why the bug goes unnoticed. The standard gives you no guarantee of it.",
        },
        {
          t: 'The `u` suffix makes the constant 64 bits wide, so the shift cannot overflow',
          why: '`u` only changes signedness. The constant stays the width of `unsigned int`.',
        },
        {
          t: 'It is only a style convention; both forms compile to the same thing',
          why: "The two forms really do mean different things. One is fully defined and the other isn't, and sanitizers report it.",
        },
      ],
    },
    {
      q: '`uint8_t x = 0x0F;` Which condition is true?',
      kind: 'code',
      choices: [
        {
          t: '`(uint8_t)~x == 0xF0`',
          ok: true,
          why: '`~x` is computed at `int` width and gives `0xFFFFFFF0`. The cast truncates that back to `0xF0` before the comparison.',
        },
        {
          t: '`~x == (uint8_t)0xF0`',
          why: "`~` is applied after `x` has been promoted to `int`, so it produces `0xFFFFFFF0`. That isn't equal to 240.",
        },
        { t: '`!x == 0xF0`', why: '`!` is logical NOT. It yields 0 or 1, never a bit pattern.' },
        {
          t: '`-x == 0xF0`',
          why: 'Arithmetic negation gives −15. Two\'s complement negation is "invert, then add one", so it isn\'t the same as inversion alone.',
        },
      ],
    },
    {
      q: 'A 12-bit ADC result arrives left-aligned in a 16-bit word (bits 15:4). Which expression gives the sample as a number 0–4095?',
      kind: 'code',
      choices: [
        {
          t: '`raw >> 4`',
          ok: true,
          why: 'Shifting right by 4 moves bit 4 down to bit 0. Because `raw` is an unsigned 16-bit value, zeros fill in at the top.',
        },
        {
          t: '`raw & 0xFFF0`',
          why: 'This clears the unused low bits, but the sample stays where it was, so the value is 16 times too large.',
        },
        {
          t: '`raw << 4`',
          why: 'This moves the sample further up. Once the result is stored in 16 bits, its top four bits are thrown away.',
        },
        {
          t: '`raw / 4`',
          why: 'Dividing by 4 is a shift by 2. Moving down four positions is a division by 16.',
        },
      ],
    },
    {
      q: 'What is `0x04 && 0x02`, and what is `0x04 & 0x02`?',
      kind: 'concept',
      choices: [
        {
          t: '1 and 0',
          ok: true,
          why: 'Logical AND asks "are both non-zero?", and here they are, so it yields 1. Bitwise AND compares bit positions, and these two values have no set bit in common.',
        },
        {
          t: '0 and 0',
          why: "Logical operators don't look at individual bits. Any non-zero operand counts as true.",
        },
        {
          t: '1 and 6',
          why: "You'd get 6 from the bitwise OR of the two values, which isn't one of the operators asked about.",
        },
        { t: '6 and 0', why: "`&&` always produces 0 or 1. It never combines the operands' bits." },
      ],
    },
    {
      q: 'What does `x ^ x` evaluate to for any unsigned `x`, and why is XOR used for toggling?',
      kind: 'concept',
      choices: [
        {
          t: '0; XOR with 1 flips a bit and XOR with 0 leaves it unchanged',
          ok: true,
          why: 'Any bit XORed with itself is 0. When you XOR with a mask, the masked bits are inverted and all the others are left alone.',
        },
        {
          t: '`x`; XOR copies the bits that are set',
          why: 'Copying the set bits is what OR or AND of a value with itself does. XOR reports where two operands *differ*.',
        },
        {
          t: 'All ones; XOR sets every bit that appears in either of its operands',
          why: 'That describes OR followed by something else. Two identical operands never differ in any position.',
        },
        {
          t: '`2 * x`; XOR adds without carry',
          why: "XOR is addition without carry, that part is right. But adding without carry cancels identical bits. It doesn't double them.",
        },
      ],
    },
  ],
};

export default [cModel, pointers, ptrArith, bitwise];
