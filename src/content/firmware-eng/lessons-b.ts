// Firmware engineering, part B: hardware abstraction, drivers, architecture.
// Code blocks marked host-tested are verbatim copies of files that were compiled and run (see examples/firmware-eng).
import { clFakeHal, clTimeout, clUartTx, clI2cSensor, clImageHeader } from './clabs.ts';
import type { Lesson } from '../../core/types.ts';

const C = String.raw;

/* ============================================================== 4. HAL */
const hal: Lesson = {
  id: 'fw-hal',
  title: 'Hardware abstraction layers',
  minutes: 57,
  summary:
    'Where you draw the line between logic and hardware, two ways to implement that boundary in C, and how the same application runs on a PC, a fake and a microcontroller.',
  skills: ['fw-hal-design', 'fw-host-test'],
  blocks: [
    `## Why firmware needs a hardware boundary

Take the door-lock firmware from the last lesson and suppose it works on an ESP32. Two problems are waiting for it:

- **Porting.** The target chip changes. The eCTF target, for example, changed from the MAX78000FTHR in 2024 and 2025 to the TI MSPM0L2228 in 2026. Register names, SDK functions, pin numbers and the UART API are all different.
- **Testing.** Some faults take too long to reproduce on a board. Picture the bug report "after about seven weeks of uptime the lock opened and stayed open". Nobody can wait seven weeks for each test.

How hard these are depends on one design choice. If the lock logic calls \`gpio_set_level()\` and \`esp_timer_get_time()\` directly, both are hard. Porting means editing every file, and testing means a board, a serial cable and a calendar.

Now suppose the logic only ever calls five functions that the project itself defines. Both problems become manageable. Porting means rewriting those five. Testing means implementing them on a PC, where "seven weeks" is one assignment to a variable.

That small set of functions is a **hardware abstraction layer (HAL)**: the project defines it, and the application logic reaches the hardware only through it. The logic calls those functions and never a vendor API or a register.`,

    `## What a HAL is

A HAL is an **interface**: a header file that declares what the application needs from the hardware, written in the application's terms. Behind it sit one or more **implementations** (also called ports or backends), one per target.

\`\`\`
        application logic          (ring buffer, parser, state machine: no hardware)
   ───────────── hal.h ─────────────   the interface: 5 function declarations
   hal_esp32.c │ hal_benchmcu.c │ hal_posix.c │ hal_fake.c      one is linked in
\`\`\`

Here's the complete interface of this section's example. It's short on purpose:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'examples/firmware-eng/include/hal.h (excerpt): the five functions the application is allowed to call.',
      code: C`typedef enum { HAL_PIN_LATCH, HAL_PIN_LED, HAL_PIN_COUNT } hal_pin_t;

void     hal_init(void);
bool     hal_uart_read(uint8_t *byte);         /* true if a byte was fetched; never blocks */
void     hal_uart_write(uint8_t byte);         /* may wait for the transmitter, bounded    */
uint32_t hal_millis(void);                     /* monotonic, wraps after 2^32 ms           */
void     hal_gpio_write(hal_pin_t pin, bool level);`,
      explain: [
        {
          lines: '1',
          md: 'Pins are named by **role** (`HAL_PIN_LATCH`) and never by number. Which physical pin the latch is on is the port\'s business. The application can\'t even express "GPIO 32".',
        },
        {
          lines: '4',
          md: "`hal_uart_read` never blocks. It returns false when nothing is waiting. That promise is written in the comment because the type can't express it, and it matters: a port that blocked here would freeze the whole application.",
        },
        {
          lines: '6',
          md: 'Time is exposed as "milliseconds since boot, wrapping", which is the one thing the lock logic needs. The interface offers no timer handle and no prescaler.',
        },
      ],
    },

    `### What to abstract, and what to leave out

A HAL is only useful if it stays **small**, because every function in it has to be written again for every target. You can decide what goes in with three questions:

| Question | If yes | Example |
|---|---|---|
| Does the application's *logic* need it? | Put the need, not the mechanism, in the interface | "write the latch" yes; "set pin drive strength" no |
| Does it differ between targets? | It belongs behind the interface | UART registers, clock setup, pin numbers |
| Is it the same everywhere? | It is not hardware: keep it above the HAL | CRC calculation, parsing, state machines |

Three things do **not** belong in the application-facing HAL:

- **One-time configuration** such as clock trees, pin multiplexing and baud rates. That happens inside \`hal_init()\` and it's different on every chip. If you try to make "configure a UART" portable, you end up with a struct of forty fields that no two chips interpret the same way.
- **Every feature of every peripheral.** Abstract what you use. An interface designed for hypothetical future needs is always wrong about them.
- **Timing-critical inner loops.** If a bit-banged protocol needs 200 ns edges, the loop lives in the port.`,
    {
      t: 'callout',
      kind: 'note',
      title: 'HAL, BSP and driver: three words used loosely',
      md: `You'll see "HAL" used for two different things, so it's worth separating them.

Vendors call their peripheral libraries "HAL" (STM32 HAL, ESP-IDF's \`hal\` component, TI DriverLib, the MSDK peripheral drivers). Those abstract over *one vendor's chip family*.

The HAL in this lesson is **yours**. It abstracts over vendors, and on each target it's implemented *using* that vendor's library.

A **BSP** (board support package) describes one board: which pin is the LED, which UART is the console. The MSDK's \`FTHR_RevA\` board files are a BSP. They record, for example, that the Feather's console is UART0 at 115200 and that its RGB LED is on P2.0 to P2.2, active low.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'You move the door lock from the ESP32 to Bench-MCU. With the boundary drawn as this lesson describes, which files do you have to write or change?',
          kind: 'arch',
          choices: [
            {
              t: 'A new port file, plus the build rule',
              ok: true,
              why: `The application and services only call the five \`hal.h\` functions. A new port implements those five, and the build links it in place of the old one.`,
            },
            {
              t: '`app.c` and `lock.c`, to rename the GPIO calls',
              why: `Neither file names a GPIO number, a register or an SDK function. They call the HAL by pin role, so the change of target does not reach them.`,
            },
            {
              t: '`hal.h`, to add the Bench-MCU pin numbers',
              why: `The interface names roles and never pin numbers. Which pin carries the latch is decided inside the port.`,
            },
            {
              t: 'Every file that includes `hal.h`',
              why: `Including the header ties a file to the interface, which stays the same. Only the code behind the interface is specific to the target.`,
            },
          ],
        },
      ],
    },

    `## Two ways to implement the boundary in C

You have one header and several implementations. Something has to connect a call in the application to the right implementation, and C gives you two ways to do it.

### Link-time substitution

Declare plain functions in \`hal.h\`. Provide several \`.c\` files that each define all of them. Then let the **build system** choose which one to compile and link. That's what the example's Makefile does:

\`\`\`make
# The application test links the real application against the fake HAL.
$(BUILD)/test_app: tests/test_app.c $(APP) port/hal_fake.c | $(BUILD)

# Same application sources, different HAL: link-time substitution.
$(BUILD)/doorlock: $(APP) port/hal_posix.c port/main_posix.c | $(BUILD)
\`\`\`

\`$(APP)\` is the same four source files in both rules. Only the HAL file listed after it changes: \`hal_fake.c\` for the test, \`hal_posix.c\` for the PC program.

### A table of function pointers

The second way makes the choice while the program runs. Put the operations in a struct, and pass the application a pointer to it:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'A HAL as a table of function pointers: two backends in one program.',
      code: C`#include <stdint.h>
#include <stdio.h>

/* Interface: a table of operations. One instance per backend. */
typedef struct {
    void     (*uart_write)(uint8_t byte);
    uint32_t (*millis)(void);
} hal_ops_t;

/* The application receives the table; it never names a backend. */
static void app_greet(const hal_ops_t *hal)
{
    const char *msg = "ready\n";
    while (*msg != '\0') hal->uart_write((uint8_t)*msg++);
}

/* Backend A: the host's stdout. */
static void host_uart_write(uint8_t byte) { putchar(byte); }
static uint32_t host_millis(void) { return 0; }
static const hal_ops_t host_hal = { host_uart_write, host_millis };

/* Backend B: a recorder for tests. */
static char rec[16];
static unsigned rec_len;
static void rec_uart_write(uint8_t byte) { if (rec_len < sizeof rec - 1) rec[rec_len++] = (char)byte; }
static const hal_ops_t rec_hal = { rec_uart_write, host_millis };

int main(void)
{
    app_greet(&host_hal);                 /* both backends in ONE program, chosen at run time */
    app_greet(&rec_hal);
    printf("recorded %u bytes\n", rec_len);
    return 0;
}`,
      explain: [
        {
          lines: '5-8',
          md: 'Here the struct is the interface. Each member holds the address of a function with a fixed signature.',
        },
        {
          lines: '14',
          md: "`hal->uart_write(...)` loads the function address from the table and makes an indirect call. On Cortex-M that's a load plus `blx`. It costs a few cycles more than a direct call, and the compiler can't inline through it.",
        },
        {
          lines: '20',
          md: 'A `const` table lives in flash. That saves RAM, and it matters for security too: a table in RAM is a set of function pointers that an attacker with a memory-write bug can redirect.',
        },
      ],
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Which one?',
      md: `**Link-time substitution** is the default for firmware. It has zero run-time cost, the calls are direct so the compiler can inline them, there are no pointers to corrupt, and a missing function is a link error instead of a NULL call. Its limit is one implementation per program.

**Function-pointer tables** are for when one image needs several implementations *at the same time*. Examples are two I2C buses with different hardware behind the same sensor driver, or a storage layer over both internal flash and an SD card. Drivers for bus devices almost always take a bus object for that reason (you'll see this in the next lesson).

There is a third way, and you should avoid it: \`#ifdef TARGET_ESP32\` scattered through application code. Every new target touches every file, and no single build ever compiles all the branches, so they rot.`,
    },
    {
      t: 'figure',
      caption:
        'The two techniques side by side, using the names from the examples above. Link-time substitution puts one implementation in each build; a table of function pointers lets several live in one image, chosen by the pointer passed in.',
      svg: `<svg viewBox="0 0 680 240" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="fwhal-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  <path d="M340,10 V230" stroke="var(--line)" stroke-width="2" fill="none"/>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="30" y="40" width="280" height="56" rx="6" fill="var(--surface)"/>
    <rect x="30" y="150" width="130" height="40" rx="6" fill="var(--copper-soft)"/>
    <rect x="180" y="150" width="130" height="40" rx="6" fill="var(--copper-soft)"/>
    <rect x="370" y="40" width="280" height="56" rx="6" fill="var(--surface)"/>
    <rect x="370" y="150" width="130" height="40" rx="6" fill="var(--mask-soft)"/>
    <rect x="520" y="150" width="130" height="40" rx="6" fill="var(--mask-soft)"/>
    <path d="M120,96 L97,147" fill="none" stroke-dasharray="5 4" marker-end="url(#fwhal-a)"/>
    <path d="M220,96 L243,147" fill="none" stroke-dasharray="5 4" marker-end="url(#fwhal-a)"/>
    <path d="M460,96 L437,147" fill="none" marker-end="url(#fwhal-a)"/>
    <path d="M560,96 L583,147" fill="none" marker-end="url(#fwhal-a)"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="170" y="26" font-weight="bold">At link time</text>
    <text x="510" y="26" font-weight="bold">At run time</text>
    <text x="170" y="63" font-weight="bold">application objects</text>
    <text x="170" y="84">call hal_uart_write()</text>
    <text x="95" y="175">hal_fake.o</text>
    <text x="245" y="175">hal_posix.o</text>
    <text x="170" y="222">the build links one of them</text>
    <text x="510" y="63" font-weight="bold">app_greet(hal)</text>
    <text x="510" y="84">calls hal-&gt;uart_write()</text>
    <text x="435" y="175">host_hal</text>
    <text x="585" y="175">rec_hal</text>
    <text x="510" y="222">both in one image</text>
  </g>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In the function-pointer example, suppose `host_hal` were declared without `const`. What changes?',
          kind: 'security',
          choices: [
            {
              t: 'The table sits in RAM, where a stray write can redirect it',
              ok: true,
              why: `A table in writable memory is a set of call targets that any stray or attacker-controlled write can change. A \`const\` table in flash cannot be overwritten by an ordinary store.`,
            },
            {
              t: 'It stops compiling, because function pointers must be const',
              why: `Function pointers in a non-\`const\` struct are ordinary C. The program compiles and runs as before; what changes is where the table is stored.`,
            },
            {
              t: 'Calls get faster, because reading RAM is cheaper than flash',
              why: `Speed was never the reason for \`const\` here, and the indirect call works the same way. Think about who else is able to write to RAM.`,
            },
          ],
        },
      ],
    },

    `## Worked example: one application, four backends

Let's look at link-time substitution in a real project. \`examples/firmware-eng/port/\` contains four implementations of the same five functions:

| File | Target | UART | Time | Status |
|---|---|---|---|---|
| \`hal_fake.c\` | unit tests | scripted input, recorded output | a variable the test sets | host-tested (\`make test\`) |
| \`hal_posix.c\` | a PC program | non-blocking stdin / stdout | \`clock_gettime\` | host-tested (\`make demo\`) |
| \`hal_benchmcu.c\` | Bench-MCU | UART0 registers | TIMER0 expiry flag | compiled on the host (\`make port-check\`); runs in the C lab |
| \`hal_esp32.c\` | ESP32, ESP-IDF | IDF UART driver | \`esp_timer_get_time\` | compiled for the \`esp32\` target with ESP-IDF v6.1; not run on a board |

The fake is the backend you'll use most often, because every unit test runs against it. Here's its core:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption:
        'examples/firmware-eng/port/hal_fake.c (excerpt). The inputs are scripted, the outputs are recorded, and time is a variable.',
      code: C`void hal_init(void) { }

bool hal_uart_read(uint8_t *byte)
{
    if (s_rx_pos == s_rx_len) return false;
    *byte = s_rx[s_rx_pos++];
    return true;
}

void hal_uart_write(uint8_t byte)
{
    assert(s_tx_len + 1u < FAKE_BUF);
    s_tx[s_tx_len++] = (char)byte;
    s_tx[s_tx_len] = '\0';
}

uint32_t hal_millis(void) { return s_now; }

void hal_gpio_write(hal_pin_t pin, bool level)
{
    assert(pin < HAL_PIN_COUNT);
    s_pins[pin] = level;
}`,
      explain: [
        {
          lines: '3-8',
          md: 'The "UART" hands out bytes that a test pushed in earlier, and reports no data when they run out. That\'s the same contract as the real port.',
        },
        {
          lines: '10-15',
          md: 'Transmitted bytes are appended to a string that the test can compare. The `assert` guards the fake itself, because test tooling that silently overflowed would produce confusing failures.',
        },
        {
          lines: '17',
          md: "Time doesn't pass by itself here. It's a variable, so a test that advances it by 30 000 ms takes nanoseconds.",
        },
      ],
    },
    `Next is a test that uses the fake. Read it as you would a specification of the product, because that's what it amounts to:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'examples/firmware-eng/tests/test_app.c (excerpt): the lockout behaviour, tested through the fake HAL.',
      code: C`static void test_wrong_pin_three_times_locks_out(void)
{
    start();
    send("PIN 0000\n");  CHECK_STR(fake_tx(), "DENIED\n");
    send("PIN 1111\n");  CHECK_STR(fake_tx(), "DENIED\n");
    send("PIN 2222\n");  CHECK_STR(fake_tx(), "LOCKOUT\n");
    CHECK(fake_pin(HAL_PIN_LED));
    send("PIN 4921\n");  CHECK_STR(fake_tx(), "LOCKOUT\n");   /* right PIN, still refused */
    CHECK(!fake_pin(HAL_PIN_LATCH));
    fake_advance_ms(LOCK_LOCKOUT_MS);
    app_poll();
    CHECK(!fake_pin(HAL_PIN_LED));
    send("PIN 4921\n");  CHECK_STR(fake_tx(), "OK\n");
}`,
      explain: [
        {
          lines: '4-6',
          md: 'Each `send` pushes text into the fake UART and runs one `app_poll()`. The reply is then waiting in `fake_tx()`.',
        },
        {
          lines: '8',
          md: 'This is the line that matters for security: during lockout, the correct PIN is refused.',
        },
        {
          lines: '10-11',
          md: 'Thirty seconds pass instantly. On a bench this test would take half a minute per run, and nobody would run it.',
        },
      ],
    },

    {
      t: 'predict',
      q: "The fake HAL's clock starts at 0 for every test. The seven-week bug from the start of this lesson concerns the millisecond counter wrapping at 2³². Which fake-HAL capability lets a test reproduce it in microseconds?",
      choices: [
        {
          t: 'A function that sets the fake clock to any value',
          ok: true,
          why: 'With `fake_set_ms(0xFFFFF000)` the test starts just before the wrap. It unlocks, advances past the wrap and checks that the relock still happens at the right time.',
        },
        {
          t: 'A loop that advances the fake clock one millisecond at a time, 4 billion times',
          why: "Advancing one millisecond per iteration would work in principle, but it would take minutes per test. The question asks for microseconds, and a fake's clock doesn't have to be walked forward.",
        },
        {
          t: 'It cannot be tested on a host, because host integers are 64-bit',
          why: 'The code uses `uint32_t`, which is exactly 32 bits on every platform. So the wrap happens on the host in exactly the same way.',
        },
      ],
      reveal:
        '`tests/test_lock.c` contains exactly this test (`test_timeout_across_counter_wrap`). It starts at `0xFFFFF000` and crosses the wrap. It passes because `lock.c` compares times with a wrapped subtraction.',
    },

    { t: 'widget', name: 'c-lab', props: clFakeHal },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'A fake that is kinder than the hardware',
      md: `Suppose the fake UART never reports "no data", never drops a byte and transmits instantly. Then the application is only being tested against a device that doesn't exist.

A fake must honour the **contract** of the interface, including the awkward parts: "read may return false", "write may take time", "time wraps".

The best fakes go further and let a test *inject* faults: make the next write fail, deliver bytes one at a time, jump the clock.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A fake `hal_uart_read` always returns true, handing out a newline once its script runs out. Which application bug can the tests then never catch?',
          kind: 'code',
          choices: [
            {
              t: 'Code that mishandles "no byte waiting"',
              ok: true,
              why: `The real port returns false when nothing has arrived. If the fake never does, no test runs the path where the application has to wait for the rest of a line.`,
            },
            {
              t: 'A ring buffer index that forgets to wrap',
              why: `That bug lies in the service code and shows up once enough bytes pass through, whatever the fake returns at the end of its script.`,
            },
            {
              t: 'A latch that opens after a wrong PIN',
              why: `A test can still send a wrong PIN through this fake and check the latch, so that bug stays within reach.`,
            },
            {
              t: 'A timeout that fails across the wrap',
              why: `Time comes from \`hal_millis\`, which the test controls separately. The UART fake has no effect on it.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'security',
      md: `A HAL is also a security boundary that you can review. If the only way to drive the latch is \`hal_gpio_write(HAL_PIN_LATCH, …)\`, then a search for that one call shows you every place the door can open. In the example that's exactly one line in \`app.c\`.

When any file can write any GPIO register, the question "where can the door open?" has no short answer.`,
    },
    {
      t: 'worked',
      title: 'Porting the latch to a board whose driver is active low',
      problem: `Suppose a new board switches the latch through a driver that opens the latch when its MCU pin is **low** and keeps it closed when the pin is high. The application still calls \`hal_gpio_write(HAL_PIN_LATCH, true)\` to open it. Write the port side so that the application does not change, and so that the latch cannot pulse open while the board starts up.`,
      steps: [
        {
          ask: 'Which side has to know about the inversion?',
          md: `Only the port. The contract says \`true\` means "latch open", in the application's terms. The port for this board translates that into a pin level: \`hal_gpio_write\` drives the pin low for \`true\` and high for \`false\`. \`app.c\`, \`lock.c\` and the fake HAL stay exactly as they are.`,
        },
        {
          ask: 'What level must the pin have from power-on until the application first runs?',
          md: `High, because high means closed on this board. On many MCUs a pin starts as an input after reset and drives nothing, so the board also needs a pull resistor that holds the driver in its closed state by itself until \`hal_init\` runs. Check the schematic for it.`,
        },
        {
          ask: 'In `hal_init`, which do you write first: the output level or the pin direction?',
          md: `The level. On most GPIO blocks you can load the output data register while the pin is still an input. If you make the pin an output first, it drives whatever the data register held after reset, often 0, and on this board a 0 opens the latch until your next write corrects it. So write the level high, then make the pin an output. Register names, and whether this order is possible, differ between chips, so check the reference manual.`,
        },
        {
          ask: 'How do you confirm it before connecting the real latch?',
          md: `Put a logic analyser or an LED on the pin, reset the board several times and check that the pin never goes low during start-up. Then check that \`true\` from the application gives a low pin. Only then connect the driver.`,
        },
      ],
      takeaway: `Polarity is a fact about the board, so it lives in the port and the application keeps its meaning. When a pin drives something that matters, set its level before you make it an output, and watch the start-up on an analyser before you connect the load.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: the first run of a new port',
      md: `A new port is the first code that drives real pins on that board. A wrong role-to-pin mapping can drive a pin that another device is also driving, or a pin the chip samples at reset to decide how to boot. Before you enable any output, check each role against the board schematic. Power the board from a current-limited supply for the first runs, and leave actuators disconnected until the pins behave as expected on a logic analyser. Bring the port up one function at a time: UART output first, then time, then each GPIO.`,
    },

    {
      t: 'exercise',
      prompt: `**Design exercise: where does the boundary go, and how is it implemented?** A battery-powered soil sensor measures moisture, shows it on a small display and sends it by radio once a minute. Version 1 uses an analogue probe on an ADC pin; version 2 will use a digital probe on I2C. The firmware must be unit-tested on a PC.

Three interfaces have been proposed for the measurement:

- **A** \`uint16_t hal_adc_read(uint8_t channel);\` and the application converts counts to percent.
- **B** \`bool hal_moisture_permille(uint16_t *out);\` returning false if no valid reading is available.
- **C** \`#ifdef PROBE_ANALOG … #else … #endif\` around the measurement code in the application.

Choose one, and choose link-time substitution or a function-pointer table to implement it. Justify both choices by saying what breaks, and when, with the options you rejected.`,
      hints: [
        'What does the *application* need to know: a voltage, or how wet the soil is? Which of the three interfaces keeps working unchanged when the probe changes?',
        'Now think about failure. An I2C probe can be unplugged, or it can fail to acknowledge. Which signatures can report that, and what would the others return instead?',
        'For the implementation: does one firmware image ever contain both probes at once? If it does not, what does a table of function pointers buy you, and what does it cost in RAM, speed and attack surface?',
      ],
      solution: `**Interface B, by link-time substitution.**

Take the three interfaces in turn.

- **A** exports the mechanism. The calibration from ADC counts to moisture belongs to one particular probe, so it ends up in the application. Version 2 has no ADC channel to read, so the application has to be rewritten in exactly the place where it should have been stable. A also can't say "no reading": a missing probe returns some number that looks like dry soil.
- **C** works on the day it's written. But each build compiles only one branch, so the other rots unnoticed. A third probe touches every \`#ifdef\`. And the host test has to pick one branch, so the other is never tested.
- **B** states the need in the application's units, and it can fail. Each port (analogue, I2C, and the fake for tests) hides its own conversion. The fake can return any value, or false, on demand, and that's how the "probe unplugged" path gets tested.

Now the implementation. **Link-time substitution** fits because one image contains exactly one probe. The calls are direct, a missing implementation is a link error, and there's no pointer table in memory to corrupt.

A **function-pointer table** would only be the right answer if a single image had to support both probes at once and pick one at run time, for example by detecting at boot which one is fitted. You'd then pay an indirect call and a NULL check per use.

The question that decides all of this is "what changes independently of what?" The probe changes. The meaning of "moisture" doesn't. The boundary goes between them.`,
    },

    `## A harder case: adding a keypad and non-volatile storage to the HAL

The lock gains a keypad that's read over I2C. It must also store the bad-attempt counter in non-volatile memory, so that power-cycling doesn't reset the lockout.

Design the additions to \`hal.h\`. Write the function declarations and, for each one, a comment line stating its contract: does it block, what are the units, what can fail?

Then decide what the fake needs so that a test can (a) simulate a power cycle and (b) simulate a write to non-volatile memory that fails.

Check your answer against these questions:

- Did "I2C" appear in the application-facing interface, or did you abstract the *keypad* ("is a key waiting, and which")?
- Does your storage function return a status?
- Can the fake keep its storage across \`app_init()\`, so that a "reboot" is a second call to that function and nothing more?`,
    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Programming Guide: UART driver',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/uart.html',
        },
        {
          title: 'Analog Devices MSDK: FTHR_RevA board.h (a board support package)',
          url: 'https://github.com/analogdevicesinc/msdk/blob/main/Libraries/Boards/MAX78000/FTHR_RevA/Include/board.h',
        },
        { title: 'GNU Make manual', url: 'https://www.gnu.org/software/make/manual/make.html' },
      ],
    },
  ],
  quiz: [
    {
      q: 'Which declaration belongs in an application-facing HAL for a thermostat?',
      kind: 'arch',
      choices: [
        {
          t: '`int32_t hal_temperature_millic(void);`',
          ok: true,
          why: 'It states what the application needs (a temperature, with units). The sensor type, the bus and the conversion are left to the port.',
        },
        {
          t: '`void hal_i2c1_write_reg(uint8_t addr, uint8_t reg, uint8_t val);`',
          why: "It names a specific bus instance and a register-level operation. A target with an analogue sensor on an ADC couldn't implement it.",
        },
        {
          t: '`void hal_set_gpio_alternate_function(int port, int pin, int af);`',
          why: "Pin multiplexing is one-time, chip-specific configuration. It belongs inside the port's init, where the application logic can't call it.",
        },
        {
          t: '`uint32_t hal_read_register(uint32_t address);`',
          why: "This exports the hardware wholesale and abstracts nothing. Application code that uses it is tied to one chip's register map.",
        },
      ],
    },
    {
      q: 'With link-time substitution, what happens if a port forgets to implement `hal_millis()`?',
      kind: 'code',
      choices: [
        {
          t: 'The build stops at the link with "undefined reference to `hal_millis`"',
          ok: true,
          why: "The application's object file contains an unresolved symbol, and no linked object defines it. You get the error at build time, which is the safest possible moment.",
        },
        {
          t: 'The program crashes at run time when the function is called',
          why: "That's how a function-pointer table with a NULL entry fails. A plain function that's missing never gets as far as running.",
        },
        {
          t: 'The compiler substitutes a default returning 0',
          why: "C has no default implementations. A function that's declared but never defined doesn't get filled in for you (weak symbols exist, but they are an explicit opt-in).",
        },
      ],
    },
    {
      q: 'Why is a fake HAL with a controllable clock more useful for testing timeouts than a real board?',
      kind: 'concept',
      choices: [
        {
          t: 'Tests can set time to any value instantly and repeatably, even across the counter wrap',
          ok: true,
          why: "You get determinism and speed. A 30-second lockout or a 49-day wrap is one assignment, and the outcome doesn't depend on scheduling or on bench conditions.",
        },
        {
          t: 'The PC clock that drives the fake is far more accurate than an MCU crystal',
          why: "Accuracy doesn't come into it, because the fake doesn't use the PC clock at all. Think about who decides what time it is in a test.",
        },
        {
          t: 'A real board cannot run a timeout of more than a few seconds without its watchdog resetting it',
          why: "Boards run long timeouts without trouble. What's impractical is waiting for them in every test run.",
        },
      ],
    },
    {
      q: 'A sensor driver must work on two I2C buses in the same firmware, one hardware I2C and one bit-banged. Which technique fits?',
      kind: 'arch',
      choices: [
        {
          t: 'Pass the driver a bus object containing function pointers',
          ok: true,
          why: 'Two implementations have to coexist in one image and be selected per device instance. A run-time table is the technique that provides that.',
        },
        {
          t: 'Link-time substitution: build the driver once and link both bus files',
          why: "The linker can bind each function name to only one definition per image, so both buses couldn't be present together.",
        },
        {
          t: '`#ifdef` around each bus call in the driver, selecting the bus per build',
          why: 'A compile-time switch selects one implementation for the whole build, and this firmware needs two at once. It also scatters target knowledge through the driver.',
        },
      ],
    },
    {
      q: 'Application code contains `#ifdef CONFIG_IDF_TARGET_ESP32 … #else … #endif` in eleven places. What is the main maintenance problem?',
      kind: 'arch',
      choices: [
        {
          t: 'No build compiles every branch, so the untested ones rot unnoticed',
          ok: true,
          why: 'Conditional compilation multiplies the variants of the code, and each build only checks one of them. A HAL confines the differences to one file per target.',
        },
        {
          t: 'Each `#ifdef` is evaluated at run time, so eleven of them slow the firmware down',
          why: 'Conditional compilation is resolved before the compiler proper runs, so it has no run-time cost. Its cost falls on the people maintaining the code.',
        },
        {
          t: '`#ifdef` on a `CONFIG_` symbol is not valid C11 and only works with GCC',
          why: "It's standard C. The objection is to where it's being used. Nobody disputes that it is legal.",
        },
      ],
    },
    {
      q: "In the example's `hal.h`, why is the pin type an enum of roles (`HAL_PIN_LATCH`) instead of an integer pin number?",
      kind: 'security',
      choices: [
        {
          t: 'The application cannot name a pin it has no business driving, and each board maps roles to pins',
          ok: true,
          why: 'A role enum narrows what the logic can do down to what it should do, and it moves the knowledge of the board into the port.',
        },
        {
          t: 'An enum is passed in a register, so it is faster than an integer pin number',
          why: 'Both compile to the same integer operations, so speed is no different. Look at what each type lets the application write.',
        },
        {
          t: 'GPIO numbers above 31 do not fit in an `int`, so chips with more pins need a different type',
          why: 'They fit with plenty of room. Range has nothing to do with the choice of type here.',
        },
      ],
    },
  ],
};

/* ============================================================== 5. Drivers */
const drivers: Lesson = {
  id: 'fw-drivers',
  title: 'Device drivers',
  minutes: 76,
  summary:
    'The parts every driver has, how blocking, interrupt-driven and DMA designs differ, and the habits that make a driver trustworthy: status codes, a timeout on every wait, and a stated reentrancy rule.',
  skills: ['fw-driver-write'],
  blocks: [
    `## What a driver is responsible for

A **driver** is the code that owns a peripheral or an external device. It has two jobs. The first is to make the hardware work when everything is fine. The second is to give the rest of the firmware an honest answer when it isn't.

A driver that handles only the first job can stop the whole product. Here's how that looks. A temperature logger hangs about once a week. In the debugger, its program counter turns out to be inside this loop:

\`\`\`c
while (!(I2C_STATUS & I2C_DONE)) { }      /* wait for the transfer to finish */
\`\`\`

What happened? The sensor's cable was bumped, a clock edge was lost, and the I2C peripheral is now waiting for an acknowledgement that will never come.

The loop has no other exit. So one flaky connector turns a missing reading into a dead product.`,

    `## Anatomy of a driver

Before we fix that loop, it helps to see the whole shape of a driver. Almost every one has the same parts:

| Part | Purpose | Typical signature |
|---|---|---|
| **init** | Bring the hardware to a known state; may fail | \`status_t dev_init(const dev_config_t *cfg)\` |
| **configure** | Change settings after init | \`status_t dev_set_rate(uint32_t hz)\` |
| **read / write** | Move data | \`status_t dev_read(uint8_t *buf, size_t len, uint32_t timeout_ms)\` |
| **control** | Everything else: flush, sleep, query status. The Unix name for this catch-all is *ioctl* | \`status_t dev_control(dev_cmd_t cmd, void *arg)\` |
| **interrupt handler** | Service the hardware promptly; private | \`void dev_irq_handler(void)\` |
| **private state** | Buffers, flags, counters: \`static\` in the \`.c\` file | not in the header |

You'll meet two kinds of driver in every project:

- A **peripheral driver** talks to registers of the MCU itself (UART, ADC, timer).
- A **device driver** (or bus-device driver) talks to an external chip *through* a peripheral driver, for example a temperature sensor over I2C or a flash chip over SPI. It knows the device's registers and protocol. It must not know which pins or which bus instance carry them.`,

    `## Worked example: a register-level ADC driver for Bench-MCU

Let's write a peripheral driver from the registers up. Bench-MCU's ADC has three of them (see \`docs/BENCH_MCU.md\`):

- \`ADC_CTRL\`: bit 0 is \`START\`, and bits 4 to 7 select the channel.
- \`ADC_STATUS\`: bit 0 is \`DONE\`.
- \`ADC_DATA\`: the 12-bit result.

Here's a complete driver for it. It has a public interface, private definitions, and a small \`main\` that exercises both the working path and the error paths:`,
    {
      t: 'code',
      lang: 'c',
      status: 'interp',
      caption:
        'A polling ADC driver for Bench-MCU. This was run in the course interpreter with two queued samples (2048, 100). It printed status 0 with those values, then −1 for each bad argument.',
      code: C`#include <stdint.h>
#include <stdio.h>

/* ---- adc.h: the driver's public interface ---- */
typedef enum { ADC_OK = 0, ADC_ERR_ARG = -1, ADC_ERR_TIMEOUT = -2, ADC_ERR_BUSY = -3 } adc_status_t;

void         adc_init(void);
adc_status_t adc_read(uint8_t channel, uint16_t *out);

/* ---- adc.c: private to the driver ---- */
#define ADC_START        (1u << 0)
#define ADC_CH_SHIFT     4u
#define ADC_CH_MASK      (0xFu << ADC_CH_SHIFT)
#define ADC_DONE         (1u << 0)
#define ADC_MAX_CHANNEL  15u
#define ADC_POLL_LIMIT   100u

static uint8_t s_busy;                 /* reentrancy guard: one conversion at a time */
static uint32_t s_timeouts;            /* diagnostics */

void adc_init(void)
{
    ADC_CTRL = 0u;                     /* known state: no conversion, channel 0 */
    s_busy = 0u;
    s_timeouts = 0u;
}

adc_status_t adc_read(uint8_t channel, uint16_t *out)
{
    uint32_t polls = ADC_POLL_LIMIT;

    if (out == NULL || channel > ADC_MAX_CHANNEL) return ADC_ERR_ARG;
    if (s_busy) return ADC_ERR_BUSY;
    s_busy = 1u;

    ADC_CTRL = ((uint32_t)channel << ADC_CH_SHIFT) | ADC_START;   /* select channel, start */

    while ((ADC_STATUS & ADC_DONE) == 0u) {                       /* wait, with a way out */
        if (polls == 0u) {
            s_timeouts++;
            s_busy = 0u;
            return ADC_ERR_TIMEOUT;
        }
        polls--;
    }

    *out = (uint16_t)(ADC_DATA & 0x0FFFu);                        /* 12-bit result */
    s_busy = 0u;
    return ADC_OK;
}

/* ---- application ---- */
int main(void)
{
    uint16_t raw = 0;
    adc_status_t st;

    adc_init();
    st = adc_read(3u, &raw);
    printf("ch3: status=%d raw=%u\n", (int)st, (unsigned)raw);
    st = adc_read(0u, &raw);
    printf("ch0: status=%d raw=%u\n", (int)st, (unsigned)raw);
    st = adc_read(16u, &raw);
    printf("ch16: status=%d\n", (int)st);
    st = adc_read(1u, NULL);
    printf("null: status=%d\n", (int)st);
    return 0;
}`,
      explain: [
        {
          lines: '5',
          md: 'There\'s one status type for the whole driver. Zero is success. Each failure has its own negative value, so the caller can tell "you called me wrongly" apart from "the hardware didn\'t answer".',
        },
        {
          lines: '11-16',
          md: 'Bit positions and limits are each named once. `ADC_CH_MASK` documents the field, even though this function builds the whole register value and never uses the mask.',
        },
        {
          lines: '18',
          md: 'Private state is `static`, which makes it invisible outside this file. Nothing else can set `s_busy`.',
        },
        {
          lines: '32',
          md: 'The arguments are validated before any register is touched. To see why, consider a channel of 16: shifted into the register, it would spill into bit 8.',
        },
        {
          lines: '33-34',
          md: 'This is the reentrancy guard. Suppose an interrupt handler calls `adc_read` while the main loop is in the middle of a conversion. It gets `ADC_ERR_BUSY`, and the converter is not restarted under the first caller. (On a real target the test-and-set of `s_busy` would itself need to be atomic: do it with interrupts masked.)',
        },
        {
          lines: '36',
          md: "One write selects the channel and sets START. Writing the whole register is deliberate. There are no other bits to preserve, and a single store can't be interrupted halfway.",
        },
        {
          lines: '38-45',
          md: 'The wait has a budget. On timeout the driver counts the event, releases the guard and reports. Notice that every exit path clears `s_busy`. If you forget that on an error path, the driver is locked for ever.',
        },
        {
          lines: '47',
          md: "The result is masked to 12 bits. If the reserved upper bits ever read non-zero, they don't leak into the result.",
        },
      ],
    },
    {
      t: 'figure',
      caption:
        'ADC_CTRL as this driver uses it, filled in for adc_read(3, …). Bits 1 to 3 are not used by this driver, and bit 8 is drawn only to show where an unchecked channel of 16 would land.',
      svg: `<svg viewBox="0 0 680 200" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="100" y="50" width="60" height="44" fill="none" stroke-dasharray="5 4"/>
    <rect x="160" y="50" width="60" height="44" fill="var(--sig2)" fill-opacity="0.2"/>
    <rect x="220" y="50" width="60" height="44" fill="var(--sig2)" fill-opacity="0.2"/>
    <rect x="280" y="50" width="60" height="44" fill="var(--sig2)" fill-opacity="0.2"/>
    <rect x="340" y="50" width="60" height="44" fill="var(--sig2)" fill-opacity="0.2"/>
    <rect x="400" y="50" width="60" height="44" fill="var(--surface)"/>
    <rect x="460" y="50" width="60" height="44" fill="var(--surface)"/>
    <rect x="520" y="50" width="60" height="44" fill="var(--surface)"/>
    <rect x="580" y="50" width="60" height="44" fill="var(--sig1)" fill-opacity="0.2"/>
    <path d="M164,104 H396 M404,104 H576 M584,104 H636" fill="none"/>
  </g>
  <g text-anchor="middle">
    <text x="130" y="40">8</text>
    <text x="190" y="40">7</text>
    <text x="250" y="40">6</text>
    <text x="310" y="40">5</text>
    <text x="370" y="40">4</text>
    <text x="430" y="40">3</text>
    <text x="490" y="40">2</text>
    <text x="550" y="40">1</text>
    <text x="610" y="40">0</text>
    <text x="130" y="78">0</text>
    <text x="190" y="78">0</text>
    <text x="250" y="78">0</text>
    <text x="310" y="78">1</text>
    <text x="370" y="78">1</text>
    <text x="430" y="78">0</text>
    <text x="490" y="78">0</text>
    <text x="550" y="78">0</text>
    <text x="610" y="78">1</text>
    <text x="280" y="126">CHANNEL, bits 7 to 4</text>
    <text x="490" y="126">not used here</text>
    <text x="610" y="126">START</text>
    <text x="340" y="160">adc_read(3, …) writes (3 &lt;&lt; 4) | 1 = 0x31.</text>
    <text x="340" y="184">A channel of 16 would spill into bit 8.</text>
  </g>
  <text x="10" y="78" font-weight="bold">ADC_CTRL</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Using the driver above, what value does `adc_read(5u, &raw)` write to `ADC_CTRL`?',
          kind: 'code',
          choices: [
            {
              t: '0x51',
              ok: true,
              why: `The channel goes into bits 4 to 7, so 5 << 4 = 0x50, and START is bit 0, giving 0x50 | 0x01 = 0x51.`,
            },
            {
              t: '0x15',
              why: `That puts the channel in the low bits and START at bit 4, which is the layout reversed. Check which field the shift moves the channel into.`,
            },
            {
              t: '0x50',
              why: `That selects channel 5 but leaves START clear, so no conversion would begin and the poll budget would run out.`,
            },
            {
              t: '0x06',
              why: `That adds 1 to the unshifted channel number, which sets bits 1 and 2 and leaves the channel field at zero.`,
            },
          ],
        },
        {
          q: 'On one board the ADC never sets DONE. What does the caller of `adc_read` get back, and what is in its `raw` variable afterwards?',
          kind: 'code',
          choices: [
            {
              t: '`ADC_ERR_TIMEOUT`, and `raw` keeps its old value',
              ok: true,
              why: `The poll budget runs out, so the driver counts the timeout, clears \`s_busy\` and returns \`ADC_ERR_TIMEOUT\`. It never reaches the line that writes \`*out\`, so \`raw\` is unchanged.`,
            },
            {
              t: '`ADC_OK`, and `raw` holds whatever ADC_DATA reads',
              why: `The success return is reached only after DONE has been seen. With DONE never set, the loop leaves through its other exit.`,
            },
            {
              t: '`ADC_ERR_BUSY`, and `raw` is set to 0',
              why: `BUSY is returned when another call already holds the guard. Here the guard was free, and the driver never writes \`*out\` on a failure path.`,
            },
            {
              t: 'Nothing: the call loops until DONE is set',
              why: `The loop has a second exit. When the poll budget runs out, it counts the timeout, clears the guard and returns.`,
            },
          ],
        },
      ],
    },

    `### Three driver styles: blocking, interrupt-driven and DMA

The ADC driver above waits in a loop for the hardware. That's one of three ways to drive the same peripheral. What separates them is who does the waiting.

| Style | How it works | CPU while waiting | Use when |
|---|---|---|---|
| **Blocking (polling)** | Start the operation, loop on the status flag | Stuck in the loop | Start-up code, very short operations (an ADC conversion of a few µs), early bring-up |
| **Interrupt-driven** | Start it and return; the peripheral's interrupt delivers each byte or the completion | Free | Anything that takes longer than you can afford to stall: UART at any speed, I2C, slow ADCs |
| **DMA** | Hardware copies data between peripheral and RAM by itself; one interrupt at the end (or half-way) | Free, and not interrupted per byte | High data rates: audio, fast SPI, UART above a few hundred kbaud |

Interrupt-driven and DMA drivers are **asynchronous**, which means the call returns before the work is done. The driver then needs a way to tell you it has finished: a callback, a flag that the main loop polls, or an RTOS semaphore or queue.

Remembering "a transfer is in progress" is state. So an asynchronous driver is a small state machine of the kind you built in the last lesson (idle → busy → done / error).`,
    {
      t: 'code',
      lang: 'c',
      status: 'pseudo',
      caption:
        "The shape of an interrupt-driven UART receive path. The ISR is the ring buffer's producer and the main loop is its consumer.",
      code: C`/* Called by hardware when a byte has arrived. Keep it short. */
void uart0_rx_isr(void)
{
    uint32_t status = UART_STATUS;            /* read status once */
    if (status & UART_RX_OVERRUN) s_overruns++;
    while (UART_STATUS & UART_RX_AVAIL) {     /* drain everything that is there */
        uint8_t b = (uint8_t)UART_DATA;       /* reading DATA clears the request */
        (void)rb_put(&s_rx_fifo, b);          /* producer side; full = counted drop */
    }
}

/* Called from the main loop. Never waits. */
bool uart0_read_byte(uint8_t *out)
{
    return rb_get(&s_rx_fifo, out);           /* consumer side */
}`,
      explain: [
        {
          lines: '5',
          md: 'An overrun means bytes were lost *in the hardware*, before the ISR ran. It is counted separately from FIFO drops because the two counts point at different problems. Overruns mean interrupts were masked for too long. FIFO drops mean the main loop is too slow.',
        },
        {
          lines: '6-9',
          md: 'The ISR drains in a loop because several bytes may be waiting. On some UARTs, leaving one behind can mean you get no further interrupt.',
        },
      ],
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In the receive path above, the overrun counter keeps rising while the FIFO drop counter stays at zero. Where should you look first?',
          kind: 'arch',
          choices: [
            {
              t: 'Code that masks interrupts for long',
              ok: true,
              why: `An overrun means a byte was lost in the hardware before the ISR ran, while the ring buffer still had room. Something delayed the ISR, and long critical sections are the usual cause.`,
            },
            {
              t: 'A main loop too slow to drain the FIFO',
              why: `A slow main loop fills the ring buffer, and that shows up as FIFO drops. Those are zero here.`,
            },
            {
              t: 'A ring buffer too small for the burst',
              why: `A buffer that is too small also loses bytes as FIFO drops, which are counted separately. These losses happen before the byte reaches the buffer.`,
            },
            {
              t: 'A baud-rate mismatch with the sender',
              why: `A wrong baud rate corrupts bytes, but it does not make them arrive faster than the ISR can collect them.`,
            },
          ],
        },
      ],
    },

    `### Five rules for a driver you can trust

Go back to the logger that hung in an endless loop. These five rules are what would have prevented it, along with its close relatives.

**1. Every function that can fail returns a status, and callers check it.** \`void\` is for functions that can't fail. If \`init\` can fail (device absent, wrong ID), it returns a status.

**2. Every wait has a timeout.** No \`while (!flag) {}\` without a second exit. This applies to polling loops, to waiting for a flag that an interrupt sets, and to RTOS calls (\`portMAX_DELAY\` is a hang with a nicer name).

**3. Outputs are untouched on failure.** If \`adc_read\` fails, \`*out\` keeps its old value. The reason is that half-written results get used.

**4. State the reentrancy rule.** For each function, say whether it may be called from an ISR, from several tasks, or only from one context. Then enforce what you can, with a busy flag or a mutex.

**5. Validate what comes from outside.** That means arguments from callers, and lengths and IDs from devices. A device on a bus counts as outside.`,
    { t: 'widget', name: 'c-lab', props: clTimeout },
    {
      t: 'predict',
      q: 'A UART transmit function writes each byte to the data register without checking the transmitter-ready flag. It is asked to send `"HELLO\\r\\n"` at 115200 baud on a CPU that executes millions of instructions per second. What appears on the wire?',
      choices: [
        {
          t: "Only some of the bytes: a write during the previous byte's shifting is lost",
          ok: true,
          why: 'One byte takes about 87 µs to send. The loop writes the next byte within a microsecond or so, long before the shift register is free.',
        },
        {
          t: 'All bytes, because a UART queues every byte written to its data register',
          why: 'A UART without a FIFO has room for one byte in flight (plus at most one holding register). Even with a hardware FIFO, an unchecked loop overruns it once the message is longer than the FIFO.',
        },
        {
          t: 'All bytes, but squeezed together at a higher baud rate than the one that was configured',
          why: "The baud rate comes from the divisor register. It doesn't depend on how fast the software writes.",
        },
        {
          t: 'Nothing at all: the first collision makes the transmitter shut down',
          why: "The first write finds the transmitter idle, so it's sent normally. A collision doesn't disable anything either.",
        },
      ],
      reveal:
        'On a terminal, the symptom is a message with letters missing (`HLO`). People often misdiagnose that as a baud-rate or wiring problem. Now write the driver properly:',
    },
    { t: 'widget', name: 'c-lab', props: clUartTx },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Returning an error that nobody reads',
      md: `The mistake is a call like \`sensor_read(&t);\` with the return value ignored, followed by code that uses \`t\`.

On a failed read, \`t\` is whatever was there before. Often that's a plausible old temperature, so the system runs on stale data and looks healthy.

To catch this, build with \`-Wall -Wextra\`, mark status-returning functions \`__attribute__((warn_unused_result))\` (GCC and Clang), and treat the warning as an error.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A driver waits on an RTOS semaphore that the I2C interrupt gives when a transfer finishes. Which wait follows rule 2?',
          kind: 'code',
          choices: [
            {
              t: 'Wait at most 10 ms, then return a timeout status',
              ok: true,
              why: `The wait now has a second exit, and the caller learns that the transfer failed. Choose the limit from the expected transfer time plus a margin.`,
            },
            {
              t: 'Take it with `portMAX_DELAY`, as the ISR always gives it',
              why: `\`portMAX_DELAY\` waits for ever. If the device never answers, the ISR never runs, and the task hangs as surely as the empty polling loop did.`,
            },
            {
              t: 'Poll the semaphore in a loop until the ISR gives it',
              why: `A loop with no second exit has the same flaw as a blocking wait, and it also burns CPU time the RTOS could give to other tasks.`,
            },
            {
              t: 'Take it with a timeout and ignore the return value',
              why: `The timeout gives the wait an exit, but the caller then carries on as if the transfer had worked and uses whatever is in the buffer.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Choosing a timeout for an I2C register read',
      problem: `Your sensor driver reads two data bytes from a register at 100 kbit/s. On the bus that is five bytes: address + write, register number, address + read, and two data bytes, each taking 9 clock periods including its acknowledge bit. Time comes from \`hal_millis()\`, which counts whole milliseconds. Choose \`I2C_TIMEOUT_MS\` for the wait below, and decide what the driver does when it expires. (The code is a sketch: the register, counter and status names stand for your driver's own.)`,
      code: C`status_t i2c_wait_done(void)
{
    uint32_t start = hal_millis();
    while ((I2C_STATUS & I2C_DONE) == 0u) {
        if ((uint32_t)(hal_millis() - start) >= I2C_TIMEOUT_MS) {
            s_timeouts++;
            return STATUS_TIMEOUT;
        }
    }
    return STATUS_OK;
}`,
      lang: 'c',
      steps: [
        {
          ask: 'How long should the transaction take on a healthy bus?',
          md: `One clock period at 100 kHz is 10 µs, so a byte with its acknowledge takes 9 × 10 = 90 µs. Five bytes take 5 × 90 = **450 µs**, about 0.5 ms, plus short gaps for the start, repeated start and stop conditions.`,
        },
        {
          ask: 'How much margin should the timeout give?',
          md: `Enough that a healthy device never hits it. A few times the expected time is a common choice: here **2 ms**, about 4.4 times 0.45 ms. If the device's datasheet allows it to stretch the clock, add the stated maximum.`,
        },
        {
          ask: 'With a counter that ticks once per millisecond, does a test of `>= 2` guarantee 2 ms?',
          md: `No. If the read starts shortly before a tick, the counter reaches start + 1 almost at once and start + 2 after little more than 1 ms. A difference of N ticks guarantees only N − 1 ms of real time, so to wait at least 2 ms you compare with **3**: \`I2C_TIMEOUT_MS\` = 3.`,
        },
        {
          ask: 'What must the driver do when the timeout fires?',
          md: `Count it, return a status that the caller can tell apart from a bad argument, and leave the caller's buffer untouched. The caller decides whether to retry. Meanwhile the main loop keeps running, so the watchdog is fed and the rest of the product carries on without that reading.`,
        },
      ],
      takeaway: `Work out the expected time from the bus rate, multiply by a margin, and add one tick for the counter's resolution. The timeout turns a stuck bus from a dead product into one counted, reported failure.`,
    },

    `## A bus-device driver layered on an I2C HAL

So far the driver has talked to the MCU's own registers. A device driver for an external chip is built differently. Its inputs are a **bus** and an **address**. It turns "read the temperature" into bus transactions, and it turns the bytes that come back into engineering units.

The bus is passed in as an object. That's the function-pointer technique from the HAL lesson, and it pays off twice: the same driver source serves two sensors on two different buses, and a test can hand it a fake bus.

The visualizer below shows a register read on the wire: start, address + write, register number, repeated start, address + read, data bytes, stop.`,
    {
      t: 'widget',
      name: 'i2c-visualizer',
      props: { device: 'tmp102' },
      caption: 'The I2C transaction that a temperature-sensor driver issues for one reading.',
    },
    { t: 'widget', name: 'c-lab', props: clI2cSensor },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Where does unit conversion belong?',
      md: `It belongs in the device driver. Raw counts only mean something together with the device's datasheet, and the driver is the one place that has read it. The application should see \`int32_t\` milli-degrees. It shouldn't see a 12-bit left-justified two's-complement value.

Use integers scaled to the smallest unit you need (m°C, mV, µA). Floating point costs code size. On cores without an FPU, it also costs considerable time. One such core is the Cortex-M0+ in the MSPM0L2228, which the 2026 eCTF reference design builds with \`-mfloat-abi=soft\`.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: connecting a new bus device',
      md: `Before you wire an external chip to an I2C bus, read its datasheet for the supply voltage and the highest voltage its pins accept, and compare them with your board's. A device built for a lower supply can be damaged by pull-ups to a higher rail. Make the connections with the board unpowered, and check that the bus has pull-up resistors (I2C needs them, and modules often bring their own). Then let the driver's ID check at init confirm that the device answers before any other access.`,
    },

    {
      t: 'exercise',
      prompt: `**Design exercise: blocking, interrupt-driven or DMA?** For each data path choose a driver style and justify it with a number. Assume a single-core MCU executing roughly 10 million instructions per second, on which taking any interrupt costs about 5 µs of CPU time in total (entry, a short handler, exit).

1. Reading a 12-bit ADC whose conversion takes 2 µs, once every 100 ms, from the main loop.
2. Receiving console commands on a UART at 115200 baud (8N1).
3. Streaming audio samples to an SPI DAC at 2 Mbit/s, continuously.
4. Reading a temperature sensor over I2C at 100 kbit/s: 4 bytes on the bus, once per second, in a superloop whose other duties need service every 1 ms.`,
      hints: [
        'For each path, work out two numbers: how long one operation takes, and how many bytes (or events) arrive per second.',
        'An interrupt per byte costs about 5 µs. Multiply that by the byte rate: what fraction of each second would the CPU spend in the handler? And when the wait is *shorter* than the interrupt overhead, what is the cheapest thing to do?',
        "I2C at 100 kbit/s moves one byte (9 clock periods, counting its acknowledge bit) in 90 µs. How long does a 4-byte transaction take, and what is the superloop's budget?",
      ],
      solution: `1. **Blocking (polling), with a poll limit.** The wait is 2 µs. That's shorter than the 5 µs it would cost to take an interrupt at all, and it's invisible next to a 100 ms period. An interrupt-driven driver would be slower *and* more complicated.

2. **Interrupt-driven RX into a ring buffer.** The handler cost is 11 520 bytes/s × 5 µs ≈ 58 ms per second. That's about 6 % of the CPU in the worst case, and far less for typed commands.

   Polling from the main loop would lose bytes whenever a pass takes longer than one byte time (87 µs) times the hardware FIFO depth. DMA would work, but it buys little at this rate and makes "a line has arrived" harder to detect.

3. **DMA.** 2 Mbit/s is 250 000 bytes/s. One interrupt per byte would need 250 000 × 5 µs = 1.25 s of CPU per second, which is impossible. DMA moves the bytes in hardware and interrupts once per half-buffer, a few hundred times a second.

4. **Interrupt-driven (or a state machine stepped by the I2C interrupt), not blocking.** Four bytes plus addressing is about 0.4 to 0.5 ms of bus time. If you block for it, that's half the superloop's 1 ms budget, and it's a hang if the sensor doesn't answer and there's no timeout.

   Started from the loop and completed by the interrupt, the same read costs the loop microseconds. Blocking with a timeout would only be defensible if the 1 ms duty were relaxed.

What carries over to other designs is the method, more than these four answers: **compare the wait with the cost of an interrupt, and the event rate with the CPU you can spare.**`,
    },

    `## A harder case: designing the header for an SPI flash driver

Design the driver for an SPI flash chip that's used to store firmware update images. Write only the header: function names, parameters, the status enum, and a comment on each function giving its blocking behaviour and reentrancy rule.

These are the constraints to design around:

- A page program takes on the order of a millisecond, and a sector erase takes tens to hundreds of milliseconds. Take the real figures from the part's datasheet, in the AC characteristics table.
- The device reports "busy" through a status register that you must poll.
- Writes can only clear bits, so a sector must be erased first.
- An update must survive power loss at any moment.

Then check your design against these questions:

- Is erase blocking for hundreds of milliseconds, or is there a \`flash_busy()\` poll so the main loop keeps running?
- What does \`flash_write\` return if the device is still busy? What if the range crosses the end of the chip?
- Is there a read-back verify?
- Who is allowed to call it? Could the logging module and the updater interleave commands?`,
    {
      t: 'worked',
      title: 'Range-checking an erase request in a flash driver',
      problem: `A flash driver manages a part of **0x100000** bytes (1 MiB), erased in 4 KiB sectors (0x1000 bytes). \`flash_erase(addr, len)\` takes 32-bit unsigned arguments. Decide whether each request is accepted:

- (a) addr = 0x0FF800, len = 0x1000;
- (b) addr = 0x0FF000, len = 0x1000;
- (c) addr = 0xFFFFF000, len = 0x2000.

Then write a range check that cannot be fooled by wrap-around. (The sizes describe a hypothetical part; take the real ones from your part's datasheet.)`,
      steps: [
        {
          ask: 'Is request (a) aligned to a sector?',
          md: `0x0FF800 % 0x1000 = **0x800**, so it starts in the middle of a sector. Erasing works on whole sectors, so the driver would also erase 0x800 bytes the caller never asked to lose. Reject it with an argument error.`,
        },
        {
          ask: 'Does request (b) fit inside the part?',
          md: `It is aligned (0x0FF000 % 0x1000 = 0), and 0x0FF000 + 0x1000 = **0x100000**, exactly the size. The last sector is erased and nothing beyond it, so it is accepted.`,
        },
        {
          ask: 'What does the obvious check `addr + len <= size` say about request (c)?',
          md: `In 32-bit arithmetic 0xFFFFF000 + 0x2000 = 0x1_0000_1000, which wraps to **0x1000**. That is below 0x100000, so the obvious check accepts an address far outside the part, and the driver would go on to send it to the chip.`,
        },
        {
          ask: 'How do you write the check so that it cannot wrap?',
          md: `Compare without adding: \`len <= size && addr <= size - len\`. Because \`len\` is checked first, \`size - len\` cannot wrap. For (c): 0x2000 ≤ 0x100000, but 0x100000 − 0x2000 = 0xFE000, and 0xFFFFF000 > 0xFE000, so it is rejected. For (b): 0x0FF000 ≤ 0x100000 − 0x1000 = 0xFF000, so it is accepted.`,
        },
      ],
      takeaway: `Check alignment, then check the range with a subtraction that cannot wrap, before the driver sends any command. In a flash driver a missed check costs erased data, possibly an image you needed in order to boot.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: the first erase on real flash',
      md: `Erase and program are the driver operations that cannot be undone. The first time you run a new flash driver on hardware, point it at a region you have reserved for testing, well away from any boot image or stored configuration, and read back what you wrote before you trust it. Keep a known-good image and a way to reflash the board that does not depend on the code under test. The power-loss requirement above needs testing too: remove power in the middle of a write on a development unit, never on a device someone relies on.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'SEI CERT C: ERR33-C. Detect and handle standard library errors',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/ERR33-C.+Detect+and+handle+standard+library+errors',
        },
        {
          title: 'GCC manual: common function attributes (warn_unused_result)',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Common-Function-Attributes.html',
        },
        {
          title: 'Texas Instruments MSPM0 SDK (DriverLib source and examples)',
          url: 'https://github.com/TexasInstruments/mspm0-sdk',
        },
        {
          title: 'Analog Devices MSDK (peripheral drivers for MAX78000)',
          url: 'https://github.com/analogdevicesinc/msdk',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'What is wrong with this driver function?',
      kind: 'code',
      code: C`void i2c_wait_done(void)
{
    while ((I2C_STATUS & I2C_DONE) == 0) { }
}`,
      choices: [
        {
          t: 'It has no timeout and no way to report failure',
          ok: true,
          why: 'The only exit depends on the hardware behaving. A stuck bus, a missing device or a lost clock edge makes the loop infinite. And because the function is `void`, the caller has no way to find out.',
        },
        {
          t: 'Polling a status register is not allowed; interrupts must be used',
          why: 'Polling is a legitimate technique for short waits. Look at what happens to this loop when the hardware misbehaves.',
        },
        {
          t: 'The loop body is empty, so the compiler will remove the loop',
          why: "The register is accessed through a `volatile` pointer, so each iteration really does read it. The compiler doesn't remove the loop.",
        },
        {
          t: '`== 0` should be `!= 0`',
          why: 'The loop is meant to continue while DONE is clear, so the comparison is as intended.',
        },
      ],
    },
    {
      q: 'An interrupt-driven UART driver and the main loop share a ring buffer. In which function is `rb_put` called?',
      kind: 'arch',
      choices: [
        {
          t: 'In the RX interrupt handler; the main loop only calls `rb_get`',
          ok: true,
          why: 'The ISR moves each byte from the hardware into the FIFO immediately, and the main loop consumes at its own pace. With one writer per index, the buffer needs no lock.',
        },
        {
          t: 'In the main loop, after it has polled the UART and found a byte available',
          why: "Then the byte waits in the single hardware register until the main loop gets round to it. That's exactly the overrun the buffer is there to prevent.",
        },
        {
          t: 'In both the handler and the main loop, so that no byte can be missed',
          why: 'Two producers would both write the head index. That breaks the single-producer rule and corrupts the buffer.',
        },
      ],
    },
    {
      q: 'When does DMA have a clear advantage over a per-byte interrupt?',
      kind: 'concept',
      choices: [
        {
          t: 'At high data rates, where an interrupt per byte would eat most of the CPU',
          ok: true,
          why: 'Each interrupt costs entry, handler and exit time. At hundreds of kilobytes per second that overhead dominates. DMA moves the bytes in hardware and interrupts once per block.',
        },
        {
          t: 'Whenever a transfer is longer than a single byte, because DMA costs nothing to set up',
          why: 'DMA does have a setup cost, and it adds complexity. For short, slow transfers those outweigh a handful of interrupts.',
        },
        {
          t: 'When the peripheral has no status register for an interrupt handler to read',
          why: "DMA is triggered by the same peripheral requests as interrupts are. It doesn't replace status reporting.",
        },
      ],
    },
    {
      q: "A driver's `read` function fails halfway. What should it do with the caller's output buffer?",
      kind: 'concept',
      choices: [
        {
          t: 'Leave it as it was, or report how many bytes are valid, and return an error',
          ok: true,
          why: 'A caller that mishandles the error then at least works on old or obviously absent data. A caller that checks the error knows precisely what it has.',
        },
        {
          t: 'Fill it with zeros so that no stale data remains, and return success',
          why: 'Zero is a valid reading for many sensors. Reporting success with invented data hides the failure completely.',
        },
        {
          t: 'Leave the partial data in place and return success, since most of the bytes are valid',
          why: 'The caller would treat a mixture of new and stale bytes as a complete, valid result.',
        },
      ],
    },
    {
      q: "A temperature driver's `init` reads the device's ID register and compares it with the expected value. What does this buy you?",
      kind: 'concept',
      choices: [
        {
          t: 'It tells "no device", "bus fault" and "wrong device" apart at start-up',
          ok: true,
          why: 'An identity check turns three silent failure modes into explicit error codes, and it does so at the earliest possible moment.',
        },
        {
          t: 'It calibrates the driver to the individual part, which makes readings more accurate',
          why: 'Accuracy is a property of the sensor and its configuration. Reading an ID changes neither.',
        },
        {
          t: 'The I2C specification requires an ID read before any other register access',
          why: 'I2C defines addressing and acknowledgement only. ID registers are a convention of individual devices, and using them is a design choice.',
        },
      ],
    },
    {
      q: 'Why must an ISR-callable driver function not take a mutex?',
      kind: 'arch',
      choices: [
        {
          t: 'The interrupted code may hold the mutex and cannot run to release it until the ISR returns',
          ok: true,
          why: "An ISR can't block. The code holding the mutex is below it on the same CPU and makes no progress until the ISR returns, so the wait would never end. RTOSes forbid blocking calls in ISRs for this reason.",
        },
        {
          t: 'Taking and releasing a mutex costs too many cycles for the microsecond budget of an interrupt handler',
          why: "Speed isn't the issue. Even an instant mutex operation would leave the real problem in place. Think about who might already hold the mutex.",
        },
        {
          t: 'ISRs run on a separate interrupt core, where the task-level mutex does not exist',
          why: 'On a single-core MCU the ISR runs on the same CPU as the code it interrupted. There is no separate interrupt core.',
        },
      ],
    },
  ],
};

/* ============================================================== 6. Architecture */
const arch: Lesson = {
  id: 'fw-arch',
  title: 'Modular firmware architecture',
  minutes: 67,
  summary:
    "Layers and the direction dependencies may point, how you keep state out of global-variable soup, when a superloop is enough and when it isn't, and firmware-wide policies for errors, assertions, logging and versions.",
  skills: ['fw-architecture'],
  blocks: [
    `## What architecture is for

The easiest way to see what architecture is for is to look at a project that has none. Such a project typically starts as one \`main.c\`. Six months later it's 4000 lines, and it has properties like these:

- \`extern\` declarations of the same forty globals are copied into nine files.
- The display code sets \`uart_busy = 1\` to stop the logger printing during a refresh.
- Nobody dares change the ADC code, because the motor code reads its internal buffer directly.
- Some functions return −1 on error, some return 0, some return 1, and \`flash_write\` returns nothing.

None of these is a bug. Together, though, they mean that every change risks breaking something unrelated, and that no part can be tested on its own.

What's missing is a set of rules saying which code may know about which other code. That set of rules is the **architecture**, and rules about dependencies are what prevent the mess above.`,

    `## Layers and the dependency rule

The first rule comes from noticing that firmware divides naturally into layers. You've already built several of them in this section:`,
    {
      t: 'ascii',
      text: `  ┌───────────────────────────────────────────────────────────────┐
  │ Application      what the product does: lock policy, commands │   app.c
  ├───────────────────────────────────────────────────────────────┤
  │ Services         reusable logic, no hardware: ring buffer,    │   ringbuf.c line_rx.c
  │                  parser, state machine, CRC, logging          │   lock.c
  ├───────────────────────────────────────────────────────────────┤
  │ Device drivers   external chips, via a bus interface          │   (tsense.c, flash.c)
  ├───────────────────────────────────────────────────────────────┤
  │ HAL              your interface to the MCU's peripherals      │   hal.h + hal_<target>.c
  ├───────────────────────────────────────────────────────────────┤
  │ BSP              this board: pins, clocks, which UART         │   board.h, pin table
  ├───────────────────────────────────────────────────────────────┤
  │ Vendor SDK / registers   ESP-IDF, MSDK, TI DriverLib, CMSIS   │   not your code
  └───────────────────────────────────────────────────────────────┘
        ▲ calls go DOWN.  Nothing calls UP: lower layers reach upward only
          through callbacks or events that the upper layer registered.`,
      caption:
        'The layers of a firmware project. The right-hand column maps the files of examples/firmware-eng onto them.',
    },
    `**The dependency rule:** a file may \`#include\` headers from its own layer and from layers *below* it. Never from above.

Here's why that one rule is worth enforcing:

- A lower layer that knows nothing about the application can be reused in the next product and tested alone.
- A change in the application can't break a driver, because the driver doesn't contain a single name from the application.
- You can check the rule mechanically: \`grep '#include "app' src/drivers/\` should print nothing.

**Data still has to flow upward.** A UART driver has to tell someone that a byte arrived, and it must not call \`app_handle_byte()\` by name. So how does the byte get up there? There are two ways:

- The upper layer *polls*: \`hal_uart_read\` returns a byte or false.
- The upper layer *registers a callback* at init: \`uart_set_rx_handler(my_fn)\`.

In both cases the driver only knows a function-pointer type. It doesn't know who is behind it.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Using the layer diagram above, which `#include` breaks the dependency rule?',
          kind: 'arch',
          choices: [
            {
              t: '`tsense.c` includes `lock.h`',
              ok: true,
              why: `\`tsense.c\` is a device driver and \`lock.h\` belongs to the services layer above it, so a lower layer now depends on a higher one.`,
            },
            {
              t: '`lock.c` includes `ringbuf.h`',
              why: `Both files are services, and including a header from your own layer is allowed.`,
            },
            {
              t: '`app.c` includes `hal.h`',
              why: `The application may call down into any layer below it, the HAL included.`,
            },
            {
              t: '`hal_esp32.c` includes an ESP-IDF header',
              why: `The port implements the HAL on top of the vendor SDK, which is the layer below it. That is the direction calls are meant to go.`,
            },
          ],
        },
      ],
    },

    `## Avoiding global-variable soup

The dependency rule covers \`#include\`. The other way modules get tangled is through shared data.

A global variable is an interface with no rules: any line in the program may read or write it at any time. There are three steps out of that, in order of preference:

**1. Make it \`static\` in one \`.c\` file.** State belongs to a module. Other modules get functions and never the variables themselves.

**2. Expose behaviour, not data.** In place of \`extern uint32_t rx_dropped;\`, offer \`uint32_t app_rx_dropped(void);\`. Readers can't corrupt it, and you can change how it's stored later.

**3. Put a module's state in a context struct** when there can be more than one instance (two UARTs, three sensors, or a unit test that wants a fresh one):`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption:
        "examples/firmware-eng/src/app.c (excerpt). The module's state is file-local, and the outputs are derived from that state in one place.",
      code: C`/* All module state is file-local. Other modules reach it only through app.h. */
static uint8_t   s_rx_storage[APP_RX_FIFO_SIZE];
static ringbuf_t s_rx;
static line_rx_t s_line;
static lock_t    s_lock;

void app_poll(void)
{
    uint32_t now = hal_millis();
    uint8_t b;

    /* Ports without an RX interrupt are pumped here; ISR-driven ports return false. */
    while (hal_uart_read(&b)) app_on_rx_byte(b);

    while (rb_get(&s_rx, &b)) {
        if (line_feed(&s_line, b)) handle_line(s_line.buf, now);
    }

    lock_dispatch(&s_lock, LOCK_EV_TICK, now);

    /* Outputs are a pure function of state, written in one place. */
    hal_gpio_write(HAL_PIN_LATCH, lock_latch_open(&s_lock));
    hal_gpio_write(HAL_PIN_LED, s_lock.state == LOCK_LOCKOUT);
}`,
      explain: [
        {
          lines: '2-5',
          md: "`static` at file scope gives these names **internal linkage**, which means that for the linker they don't exist outside `app.o`. The `nm` output in the next lesson shows them with a lower-case `b`.",
        },
        {
          lines: '3-5',
          md: 'The services (`ringbuf_t`, `line_rx_t`, `lock_t`) are context structs. The service code has no state of its own, so the tests can create as many instances as they like.',
        },
        {
          lines: '13',
          md: 'This loop is what makes the code portable across ports. On a port with an RX interrupt, the ISR calls `app_on_rx_byte`, and `hal_uart_read` returns false so the loop does nothing.',
        },
        {
          lines: '21-23',
          md: 'These are the only two lines in the application that drive outputs.',
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'The "utils.h" that includes everything',
      md: `The mistake is a header such as \`common.h\` or \`globals.h\` that every file includes and that declares every shared variable.

It does three kinds of damage. It removes the compile errors that would have told you about bad dependencies. It makes every file depend on every other. And it forces a full rebuild on any change.

The fix is for each module to get its own header, containing only what its *users* need.`,
    },

    `### Where configuration values live

Some values differ between products, boards or builds. You should be able to find each of them in one place, and they shouldn't be sprinkled through the code as literals. Where that place is depends on how often the value changes:

| Kind | Mechanism | Example |
|---|---|---|
| Fixed for a build | \`#define\` or \`static const\` in a config header; \`-D\` from the build system | \`APP_RX_FIFO_SIZE\`, \`LOG_LEVEL\` |
| Per board | The BSP: a \`board.h\` with pin and peripheral assignments | \`LOCK_PIN_LATCH\` |
| Per device (changes in the field) | A versioned, checksummed struct in non-volatile storage | calibration, user PIN |
| Large, structured options | The SDK's configuration system | ESP-IDF's Kconfig (\`sdkconfig\`), TI's SysConfig |

Check configuration at compile time wherever you can. C11 has \`_Static_assert\` for this. Here it enforces the power-of-two size that the ring buffer's mask depends on:

\`\`\`c
_Static_assert((APP_RX_FIFO_SIZE & (APP_RX_FIFO_SIZE - 1u)) == 0, "FIFO size must be a power of two");
\`\`\`

A wrong value then fails the build, which is far better than failing in the product.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Someone sets `APP_RX_FIFO_SIZE` to 96 to save RAM. What happens with the `_Static_assert` above in place?',
          kind: 'code',
          choices: [
            {
              t: 'The build fails with the power-of-two message',
              ok: true,
              why: `96 & 95 = 64, which is not 0, so the assertion is false at compile time and the compiler stops with its message.`,
            },
            {
              t: 'It builds, and the mask 95 wraps the indices wrongly',
              why: `That is what would happen without the assertion. The check exists so that this build never produces an image.`,
            },
            {
              t: 'It builds with a warning, as 96 is a multiple of 32',
              why: `Being a multiple of 32 does not make 96 a power of two, and a failed \`_Static_assert\` is an error, not a warning.`,
            },
            {
              t: 'The assertion is checked at boot and resets the device',
              why: `\`_Static_assert\` is evaluated by the compiler. Nothing of it remains in the image to run at boot.`,
            },
          ],
        },
      ],
    },

    `## Superloop or RTOS?

The modules need something to call them, and there are two common structures for that.

The **superloop** is \`for (;;) { poll_a(); poll_b(); poll_c(); }\`, with interrupts doing the time-critical capture. An **RTOS** gives each activity its own task and its own stack, and switches between them pre-emptively.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'How to choose',
      md: `Stay with a **superloop** while all three of these hold:

- every \`poll\` function is non-blocking;
- the worst-case time for one full pass is shorter than your tightest *main-loop* deadline (interrupts cover the microsecond-level ones);
- the number of activities is small enough to reason about.

A superloop needs no kernel and only one stack. Its timing is also easy to measure, because the one number you need is the worst loop time.

Move to an **RTOS** when activities have very different deadlines (a 1 ms control loop next to a 200 ms flash write), when you need blocking-style code for a complex protocol stack, or when the vendor's middleware requires it. ESP-IDF applications always run on FreeRTOS: \`app_main\` is itself a task.

An RTOS has a price. You pay one stack per task (each needs its own budget, as in the stack lesson), you get shared-data hazards between tasks, and you take on new failure modes such as priority inversion and deadlock. The RTOS section covers those.

The modules in this section work in both. \`app_poll()\` is called from a superloop on Bench-MCU and from a FreeRTOS task on ESP32.`,
    },
    {
      t: 'predict',
      q: 'A superloop has three poll functions taking 0.2 ms, 0.3 ms and (when it writes a log line to flash) up to 25 ms. UART bytes arrive at 115200 baud and are read by *polling* in the first function, with no RX interrupt and a UART that holds one received byte. What happens during a flash write?',
      choices: [
        {
          t: 'About 290 bytes arrive during the 25 ms and all but one are lost to overrun',
          ok: true,
          why: 'Work out the arrivals: 11 520 bytes/s × 0.025 s = 288 bytes. With no interrupt and a one-byte receiver, each new byte overwrites the one that was never read.',
        },
        {
          t: 'Nothing is lost: the bytes wait in the UART until the loop comes round to read them',
          why: 'They have nowhere to wait. Without an interrupt-fed FIFO, the hardware keeps only the most recent byte.',
        },
        {
          t: 'The UART slows the sender down automatically until the loop is reading again',
          why: "That only happens if hardware flow control (RTS/CTS) is wired and enabled, and the question didn't say so. A plain three-wire UART has no back-pressure.",
        },
      ],
      reveal: `This is the problem called "missed events in a superloop". You can cure it in one of three ways:

- Capture in an interrupt into a ring buffer sized for the 25 ms. The first lesson's calculation gives 512 bytes.
- Split the slow operation into steps that each take well under a byte time times the hardware FIFO depth.
- Move the slow work to a lower-priority RTOS task.`,
    },
    {
      t: 'worked',
      title: 'Checking a superloop against its deadline',
      problem: `A superloop calls four poll functions whose worst-case times you have measured: sensor 0.4 ms, command parser 0.15 ms, display 6 ms and radio 1.2 ms. The tightest main-loop deadline is 10 ms. A new requirement adds a log write to flash that takes up to 25 ms in one go, or can be split into steps of at most 1 ms each. UART bytes at 115200 baud (8N1) are captured by an RX interrupt into a ring buffer. Does the loop still meet its deadline, and how big must the ring buffer be?`,
      steps: [
        {
          ask: 'What is the worst-case pass today?',
          md: `0.4 + 0.15 + 6 + 1.2 = **7.75 ms**, under the 10 ms deadline with 2.25 ms to spare.`,
        },
        {
          ask: 'What happens if the log write runs in one piece?',
          md: `7.75 + 25 = **32.75 ms**, more than three times the deadline, every time a log write happens. Tests that run between log writes would never show it.`,
        },
        {
          ask: 'And if it is split into steps of at most 1 ms, one step per pass?',
          md: `7.75 + 1 = **8.75 ms**, inside the deadline with 1.25 ms left. The log write now takes several passes to finish, so it needs a small state of its own (which step comes next), as in the state-machine lesson.`,
        },
        {
          ask: 'How big must the RX ring buffer be for the new worst pass?',
          md: `At 115200 baud with 8N1, 11 520 bytes/s arrive. 11 520 × 0.00875 = **100.8 bytes**, so plan for 101. A 64-slot buffer holds 63, which is too few; a **128-slot** buffer holds 127.`,
        },
        {
          md: `Confirm the pass time on the board: toggle a GPIO at the top of the loop and measure the longest gap with a logic analyser while log writes are happening. The numbers above are only as good as the measured worst cases they started from.`,
        },
      ],
      takeaway: `A superloop's worst pass is the sum of every function's worst case. Long work has to be cut into bounded steps, and the same worst pass sets the size of every buffer that fills while the loop is busy.`,
    },

    `## An error-handling strategy

Remember the project where some functions returned −1 on error, some 0 and some 1. The cure is to decide once, for the whole firmware, how errors are handled, and to write it down. A workable strategy has four parts.

**Expected failures are return values.** A sensor doesn't answer, a packet has a bad CRC, a command is malformed. These *will* happen in normal operation. Functions return a status. Callers check it and decide what to do: retry, report, fall back, or pass it up.

**Programming errors are assertions.** A NULL pointer where the contract forbids one, an index that the caller guaranteed to be in range, a state that can't occur. These mean the code is wrong. An **assertion** is a check that stops the program immediately when its condition is false, close to the cause, with a file and line.

**Never use an assertion on outside input.** If an attacker can trigger an assert, they have a reset button. Outside input gets validated and rejected with an error code.

**Define the safe state.** When something unrecoverable happens (an assertion, a hard fault, the stack overflow hook), what do the outputs do? For a lock: latch closed. For a heater: off. Then record why it happened (a reset-reason code in a no-init RAM section, or a flash log) and reset or halt.

The program below shows the first two parts side by side, along with compile-time log levels:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption:
        "Compile-time log levels, a firmware assert, and the difference between a caller's bad input and an internal bug. Its output is shown below.",
      code: C`#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

/* ---- log.h ---- */
#define LOG_ERROR 1
#define LOG_WARN  2
#define LOG_INFO  3
#define LOG_DEBUG 4

#ifndef LOG_LEVEL
#define LOG_LEVEL LOG_INFO            /* set per build: -DLOG_LEVEL=LOG_DEBUG */
#endif

/* The comparison is between two constants, so the compiler deletes disabled calls,
 * including their format strings, from the image. */
#define LOG(level, tag, ...) \
    do { if ((level) <= LOG_LEVEL) { printf("[%s] ", (tag)); printf(__VA_ARGS__); printf("\n"); } } while (0)

/* ---- assert.h for firmware ---- */
static void assert_failed(const char *file, int line)
{
    printf("ASSERT %s:%d\n", file, line);   /* target: record file/line, then reset or halt */
    exit(3);
}
#define ASSERT(cond) do { if (!(cond)) assert_failed(__FILE__, __LINE__); } while (0)

/* ---- a module using both ---- */
typedef enum { ERR_OK = 0, ERR_ARG = -1, ERR_RANGE = -2 } err_t;

static uint8_t s_table[4] = { 10, 20, 30, 40 };

/* Internal helper: callers inside this module guarantee idx < 4. A violation is OUR bug. */
static uint8_t table_get(uint32_t idx)
{
    ASSERT(idx < 4u);
    return s_table[idx];
}

/* Public entry point: channel comes from a command line. A bad value is THEIR input. */
static err_t channel_gain(uint32_t channel, uint8_t *gain)
{
    if (gain == NULL) return ERR_ARG;
    if (channel >= 4u) {
        LOG(LOG_WARN, "gain", "channel %lu out of range", (unsigned long)channel);
        return ERR_RANGE;
    }
    *gain = table_get(channel);
    LOG(LOG_DEBUG, "gain", "channel %lu -> %u", (unsigned long)channel, (unsigned)*gain);
    return ERR_OK;
}

int main(void)
{
    uint8_t g = 0;
    err_t rc;
    LOG(LOG_INFO, "app", "start");
    rc = channel_gain(2, &g);
    printf("rc=%d gain=%u\n", (int)rc, (unsigned)g);
    rc = channel_gain(9, &g);
    printf("rc=%d\n", (int)rc);
    (void)table_get(7);                      /* simulate an internal logic error */
    return 0;
}`,
      explain: [
        {
          lines: '11-13',
          md: 'The level is chosen per build. Passing `-DLOG_LEVEL=LOG_ERROR` on the compiler command line overrides the default.',
        },
        {
          lines: '17-18',
          md: "`(level) <= LOG_LEVEL` compares two constants, so the optimiser removes the whole statement for disabled levels. You can see the effect in the size: in this file, built with `-Os`, the object's text section was 234 bytes at `LOG_ERROR` and 497 bytes at `LOG_DEBUG`. The `do { } while (0)` wrapper makes the macro behave as one statement after an `if`.",
        },
        {
          lines: '21-26',
          md: 'On a target, this handler would put the outputs in their safe state, save the file and line somewhere that survives a reset, and then reset. `__FILE__` strings cost flash, so some projects log a numeric module ID instead.',
        },
        {
          lines: '34-38',
          md: 'This is an internal helper, and it asserts its precondition. If the assertion fires, the module has a bug.',
        },
        {
          lines: '41-51',
          md: 'The public function validates its input and returns an error. A bad channel number from a command line is a normal event, so it is logged at WARN and nothing stops.',
        },
      ],
    },
    `When you build it with the default level and run it, it prints:

\`\`\`
[app] start
rc=0 gain=30
[gain] channel 9 out of range
rc=-2
ASSERT logassert.c:36
\`\`\`

and then it exits with status 3 from the assert handler.

Match the output to the code. The bad channel 9 produced a warning and \`rc=-2\`, and the program carried on. The call \`table_get(7)\` was an internal error, so it stopped the program at once. The \`LOG_DEBUG\` line never appears, because the default level is \`LOG_INFO\`.`,
    {
      t: 'figure',
      caption:
        'The error-handling strategy as a decision: expected failures go back to the caller as a status, while programming errors and unrecoverable faults end in the safe state, a recorded reason and a reset or halt.',
      svg: `<svg viewBox="0 0 680 270" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="fwarch-err-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="220" y="10" width="240" height="40" rx="6" fill="var(--surface)"/>
    <rect x="10" y="90" width="200" height="72" rx="6" fill="var(--ok-soft)"/>
    <rect x="240" y="90" width="200" height="72" rx="6" fill="var(--warn-soft)"/>
    <rect x="470" y="90" width="200" height="72" rx="6" fill="var(--bad-soft)"/>
    <rect x="10" y="200" width="200" height="56" rx="6" fill="var(--surface)"/>
    <rect x="240" y="200" width="430" height="56" rx="6" fill="var(--surface)"/>
    <path d="M300,50 L115,87" fill="none" marker-end="url(#fwarch-err-a)"/>
    <path d="M340,50 V87" fill="none" marker-end="url(#fwarch-err-a)"/>
    <path d="M380,50 L565,87" fill="none" marker-end="url(#fwarch-err-a)"/>
    <path d="M110,162 V197" fill="none" marker-end="url(#fwarch-err-a)"/>
    <path d="M340,162 L400,197" fill="none" marker-end="url(#fwarch-err-a)"/>
    <path d="M570,162 L520,197" fill="none" marker-end="url(#fwarch-err-a)"/>
  </g>
  <g text-anchor="middle">
    <text x="340" y="35" font-weight="bold">What kind of failure?</text>
    <text x="110" y="112" font-weight="bold">Expected failure</text>
    <text x="110" y="132">bad CRC, no ACK</text>
    <text x="110" y="152">return a status</text>
    <text x="340" y="112" font-weight="bold">Programming error</text>
    <text x="340" y="132">index out of range</text>
    <text x="340" y="152">ASSERT stops at once</text>
    <text x="570" y="112" font-weight="bold">Unrecoverable</text>
    <text x="570" y="132">hard fault,</text>
    <text x="570" y="152">stack overflow hook</text>
    <text x="110" y="222">caller retries,</text>
    <text x="110" y="243">reports or falls back</text>
    <text x="455" y="222">outputs to safe state, record why,</text>
    <text x="455" y="243">then reset or halt</text>
  </g>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A heater controller hits a hard fault. In what order should the fault handler act?',
          kind: 'arch',
          choices: [
            {
              t: 'Outputs safe, then record the reason, then reset',
              ok: true,
              why: `Making the outputs safe comes first because every later step takes time, and the heater must not stay on during it. The reason has to be saved before the reset wipes it.`,
            },
            {
              t: 'Record the reason, then reset; outputs follow the reset',
              why: `Until the reset completes, the outputs hold whatever the faulty code left, which for a heater may be on. Make them safe before anything else.`,
            },
            {
              t: 'Log the full fault over the UART, then make outputs safe',
              why: `A long log message keeps the heater in its last state while it prints, and the UART code may be what failed. The outputs come first.`,
            },
            {
              t: 'Reset at once; recording the reason can wait for reboot',
              why: `After the reset the reason is gone unless it was saved first, so you lose the evidence, and the outputs are uncontrolled until the reset happens.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: testing the safe-state path',
      md: `The safe-state code runs only when something has already gone wrong, so it is the path least likely to have been tested. Trigger it on purpose on a development unit: force an assertion in a test build, and check with a meter or logic analyser that each output reaches its safe level (latch closed, heater off) before the reset. Then check what happens after the reset. If the same fault fires again at start-up, a device that resets for ever is as stuck as a hung one, so count resets in the record that survives them and stay in a safe mode you can still reach after a few in a row.`,
    },
    {
      t: 'callout',
      kind: 'security',
      title: 'Logging and secrets',
      md: `Debug logs are a classic leak. A log line that prints a received packet also prints the PIN inside it. And a UART console left enabled in a release build hands that to anyone with a serial adapter.

So decide, level by level, what may be printed. Compile \`LOG_DEBUG\` out of release images. Never log keys, PINs or raw authentication data at any level.

The course's \`vuln-device\` simulations include devices that fail in exactly this way, so you can see it from the attacker's side.`,
    },

    `## Versioning the firmware image

Once more than one device exists, you must be able to answer one question: *exactly which build is running on this unit?* Put the answer in the image itself:

- A **semantic version** (\`MAJOR.MINOR.PATCH\`) that humans assign.
- The **source revision** (a git commit hash), injected by the build system so the version can never lie about what was compiled.
- Ideally not the build date. It makes two builds of the same source differ, and the reproducible-builds lesson explains why that matters.

An updater or bootloader needs more than that. It needs a machine-readable **image header** at a fixed position: magic number, version, length, integrity check.

The order of the fields matters, because the struct's in-memory layout *is* the file format. Explore that here, then write the validator.`,
    {
      t: 'widget',
      name: 'struct-layout',
      props: {
        source: `struct image_header {
    uint32_t magic;
    uint16_t ver_major;
    uint16_t ver_minor;
    uint32_t length;
    uint32_t crc;
};`,
      },
      caption:
        'The image header packs into 16 bytes with no padding. Try moving a uint16_t so that it sits between two uint32_t fields, and watch padding appear.',
    },
    { t: 'widget', name: 'c-lab', props: clImageHeader },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: rolling out a new image',
      md: `Before an update goes to devices in the field, make sure each unit can report exactly which build it runs, so that you can tell which ones took the update. Install the new image on development units first, then on a small group, and widen the rollout only once those keep working. The bootloader should check the image header (magic, length, integrity check) before it hands over control, and keep a known-good image it can fall back to, so that a bad build cannot leave a device that no longer boots.`,
    },

    `## A harder case: breaking a 4000-line main.c into modules

Your starting point is a 4000-line \`main.c\` for a battery-powered sensor node. It reads a sensor over I2C every 10 s, keeps a rolling average, sends readings over a radio module on UART, blinks a status LED, and accepts configuration commands over the same UART.

Propose a module breakdown. For each module give its layer, its public functions (names only), the state it owns, and which other modules it may include.

Then answer these questions:

- Which modules can be unit-tested on the host unchanged?
- What is the smallest HAL that supports them?
- Where does the conversion from raw sensor counts to physical units happen?
- Where is the decision "the battery is low, stop transmitting" made?

A sound answer has the averaging filter, the command parser and the transmit policy as hardware-free services, a sensor driver that takes a bus object, and an application that owns the policy decisions. If your design has the sensor driver deciding when to transmit, the dependency arrow is pointing up.`,
    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Programming Guide: Project Configuration (Kconfig)',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/kconfig.html',
        },
        {
          title:
            'SEI CERT C: DCL15-C. Declare file-scope objects or functions that do not need external linkage as static',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/DCL15-C.+Declare+file-scope+objects+or+functions+that+do+not+need+external+linkage+as+static',
        },
        { title: 'Semantic Versioning 2.0.0', url: 'https://semver.org/' },
        {
          title: 'MISRA C (coding guidelines; the documents are sold by MISRA, context only)',
          url: 'https://misra.org.uk/',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A UART driver file contains `#include "app.h"` so that its ISR can call `app_on_rx_byte()`. What is the architectural objection?',
      kind: 'arch',
      choices: [
        {
          t: 'A lower layer now depends on the application and cannot be reused or tested without it',
          ok: true,
          why: 'The dependency arrow points upward. You can get the same effect without it: have the application register a callback, or have it poll the driver.',
        },
        {
          t: 'An ISR is not allowed to call any function defined in another source file',
          why: "An ISR may call functions, as long as they're short and non-blocking. Which file a function lives in doesn't matter to the ISR.",
        },
        {
          t: "Every header a driver includes adds that module's declarations to the driver's RAM footprint",
          why: 'A header of declarations adds nothing to RAM. The objection has nothing to do with memory.',
        },
      ],
    },
    {
      q: 'Which is the best use of an assertion?',
      kind: 'code',
      choices: [
        {
          t: 'Checking an index that callers inside the module must keep in range',
          ok: true,
          why: 'A violated internal precondition is a programming error. Stopping at once, with a file and line, is the fastest route to the bug.',
        },
        {
          t: 'Checking that a length byte received over UART is within the buffer size',
          why: 'Received data is outside input, and it will be wrong sometimes, by accident or on purpose. If that trips an assert, anyone on the wire can reset the device at will.',
        },
        {
          t: 'Checking whether an I2C sensor acknowledged its address',
          why: 'A missing acknowledgement is a run-time failure of the environment, and you should expect it. Report it with a status code and handle it.',
        },
        {
          t: 'Checking that the user typed the correct PIN',
          why: 'A wrong PIN is ordinary input. Handling it is part of what the product normally does.',
        },
      ],
    },
    {
      q: 'Why should release builds compile debug logging out, not merely disable it at run time?',
      kind: 'security',
      choices: [
        {
          t: 'The code and its strings are absent from the image, so there is nothing to dump or re-enable',
          ok: true,
          why: 'Strings in the image reveal internals to anyone who dumps it. And a run-time switch is one corrupted variable away from turning the leak back on.',
        },
        {
          t: 'A run-time check of the log level on every call is too slow for real-time firmware',
          why: 'A single integer comparison is cheap, so speed is not the reason. Think about what stays in the image when logging is only switched off.',
        },
        {
          t: 'The C standard forbids `printf`-style logging once `NDEBUG` is defined',
          why: 'The language says nothing about build configurations. This is an engineering policy.',
        },
      ],
    },
    {
      q: "Module A needs to read module B's packet counter. Which interface is best?",
      kind: 'arch',
      choices: [
        {
          t: '`uint32_t b_packet_count(void);` in `b.h`; the counter is `static` in `b.c`',
          ok: true,
          why: 'A gets read access only. B stays free to change how the counter is represented. And no other file can modify it.',
        },
        {
          t: '`extern uint32_t b_packet_count;` in `b.h`; the counter is a global in `b.c`',
          why: 'Every file that includes the header can now write the counter as well as read it. Its type and atomicity are also frozen as part of the interface.',
        },
        {
          t: 'Write `extern uint32_t packet_count;` at the top of `a.c`, so that no header is needed',
          why: "A private extern bypasses the header. If either the declaration or the definition changes, the compiler can't check that they still match.",
        },
      ],
    },
    {
      q: 'A design has a 2 ms motor control loop, a display update taking 30 ms, and a network stack that is written in blocking style. Superloop or RTOS, and why?',
      kind: 'arch',
      choices: [
        {
          t: 'RTOS: the 2 ms loop must pre-empt the 30 ms update, and the network code needs to block',
          ok: true,
          why: 'Pre-emption lets the 2 ms loop interrupt the 30 ms update. Separate task stacks let blocking code wait without holding up anything else.',
        },
        {
          t: 'Superloop: its fixed calling order is more deterministic, which is exactly what a 2 ms loop needs',
          why: "A superloop's worst-case latency is the sum of everything else in the loop. Here that's at least 30 ms, which breaks the 2 ms requirement.",
        },
        {
          t: 'RTOS: the scheduler makes every activity run faster than it would in a loop',
          why: 'An RTOS adds context-switch overhead, so nothing runs faster. What it improves is how quickly high-priority work gets to run.',
        },
      ],
    },
    {
      q: 'A firmware image header is defined as `struct { uint8_t type; uint32_t length; uint16_t version; }` and written to flash with `memcpy` of the struct. What is the hidden problem on a 32-bit ABI?',
      kind: 'code',
      choices: [
        {
          t: 'Padding: 3 bytes after `type` and 2 at the end, so 12 bytes are stored, some of them unspecified',
          ok: true,
          why: 'Natural alignment places `length` at offset 4 and rounds the size up to a multiple of 4. A tool or another compiler that assumes 7 packed bytes will misread every field after the first.',
        },
        {
          t: '`memcpy` copies only the first member of a struct; the rest must be copied field by field',
          why: '`memcpy` copies any object byte for byte, every member included, along with whatever else lies between them.',
        },
        {
          t: 'On a little-endian CPU the fields are stored in reverse order, `version` first',
          why: 'Endianness affects the order of the bytes within each multi-byte field. The fields themselves stay in declaration order.',
        },
      ],
    },
  ],
};

export default [hal, drivers, arch];
