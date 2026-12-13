// Firmware engineering lab: a portable, tested firmware module.
import { clPortBench } from './clabs.ts';
import type { Lab } from '../../core/types.ts';

const C = String.raw;

const lab: Lab = {
  id: 'fw-lab-portable',
  title: 'Lab: a portable, tested firmware module',
  kind: 'Guided lab',
  minutes: 180,
  summary:
    'You build a line-oriented command parser, a ring buffer and a door-lock state machine behind a HAL, and unit-test them on the host under ASan and UBSan. Then you port the unchanged application to Bench-MCU and, optionally, to an ESP32 UART.',
  skills: [
    'fw-ringbuf',
    'fw-framing',
    'fw-fsm-design',
    'fw-hal-design',
    'fw-host-test',
    'fw-sanitizers',
    'fw-toolchain-inspect',
    'fw-architecture',
  ],
  objectives: [
    'Build and run a host test suite with AddressSanitizer and UndefinedBehaviorSanitizer turned on.',
    'Work out the module boundaries of a firmware project by reading its headers and its `nm` output.',
    'Add a feature test-first: you write the failing tests, then the code that makes them pass.',
    'Break a bounds check on purpose and read the sanitizer report you get back.',
    'Port the application to a new target, the simulated Bench-MCU, by writing only a HAL.',
    'Optional, if you have the hardware: bring the same application up on an ESP32 UART.',
  ],
  hardware: [
    'None required for parts 1–4 (host PC and the browser simulator).',
    'Optional part 5: an ESP32 development board, a USB cable, a 3.3 V USB-to-serial adapter and three jumper wires; an LED with a 330 Ω series resistor to stand in for the latch.',
  ],
  software: [
    'GCC 10 or later (or Clang), GNU Make, binutils. On Debian/Ubuntu: `sudo apt install build-essential`.',
    'This repository, for `examples/firmware-eng/`.',
    'Optional part 5: ESP-IDF, installed as described in the ESP32 section.',
  ],
  background: [
    `In this lab you work with the door-lock controller that the lessons of this section took apart. Here's a reminder of what it does. It accepts text commands on a UART (\`PIN 4921\`, \`LOCK\`, \`STATUS\`, \`VERSION\`) and drives a latch output and a lockout LED. It relocks after 5 s, and after three consecutive wrong PINs it refuses all PINs for 30 s.

The lock itself is only the example. What you're here to practise is the **shape** of the code. Everything that decides behaviour is hardware-independent and tested on your PC, and the only target-specific file is a HAL of five functions. You'll first prove the logic on the host, then move it to two targets without editing it.`,
    {
      t: 'callout',
      kind: 'sim',
      md: "Parts 1 to 3 run real code on your own computer. Part 4 runs in the course's C interpreter on **Bench-MCU**, a fictional MCU whose registers match no real chip. Part 5 is the only part that involves hardware. Its code was compiled for the `esp32` target with ESP-IDF v6.1 but has **not been run on a board** by the authors.",
    },
    {
      t: 'callout',
      kind: 'security',
      md: 'The demo PIN is a constant in the source. That means anyone who can dump the firmware image can read it. We did that deliberately here, so the lab can focus on structure. It is also one of the first things the security section teaches you to find and then to fix.',
    },
  ],
  diagram: [
    {
      t: 'ascii',
      text: `                         ┌──────────────────────────────────────────────┐
   UART RX bytes ───────►│ hal_uart_read()                               │
                         │      │                                        │
                         │      ▼            portable code (src/)        │
                         │  ringbuf  ──►  line_rx  ──►  handle_line      │
                         │  (FIFO)       (bytes→line)   (commands)       │
                         │                                  │ events     │
                         │                                  ▼            │
                         │   hal_millis() ──► TICK ──►   lock FSM        │
                         │                                  │ state      │
   UART TX bytes ◄───────│ hal_uart_write()  ◄── replies ───┤            │
   LATCH pin     ◄───────│ hal_gpio_write(HAL_PIN_LATCH) ◄──┤            │
   LED pin       ◄───────│ hal_gpio_write(HAL_PIN_LED)   ◄──┘            │
                         └──────────────────────────────────────────────┘
        hal.h is implemented by ONE of:
        port/hal_fake.c (tests)   port/hal_posix.c (PC)   port/hal_benchmcu.c   port/hal_esp32.c`,
      caption:
        'How data flows through the application. The five hal_ functions are the only code that touches hardware.',
    },
    {
      t: 'ascii',
      text: `Optional part 5 wiring (ESP32 dev board, 3.3 V logic). Check your board's pinout first.

  USB-serial adapter        ESP32
  ------------------        -----------------------------
  TX   ───────────────────► GPIO26  (LOCK_UART_RX)
  RX   ◄─────────────────── GPIO25  (LOCK_UART_TX)
  GND  ──────────────────── GND                  (common ground is mandatory)

  GPIO32 (latch) ──[330 Ω]──►|── GND             LED stands in for the latch driver
  GPIO33 (lockout LED) ──[330 Ω]──►|── GND

  Do NOT connect the adapter's 5 V or 3.3 V pin: the board is powered from its own USB port.
  The adapter must be a 3.3 V type; a 5 V TX line can damage the ESP32's input.`,
      caption: 'The wiring for the optional hardware part. The authors have not built or measured this circuit.',
    },
  ],
  steps: [
    {
      title: 'Part 1: build and run the tests',
      md: `Start by checking that the test suite builds and passes on your machine. In a terminal, run:

\`\`\`
cd examples/firmware-eng
make test
\`\`\`

You should see each test program list the tests it ran, followed by four summary lines and \`ALL TESTS PASSED\`:

\`\`\`
test_ringbuf: 4043 checks, 0 failures
test_line_rx: 18 checks, 0 failures
test_lock: 18 checks, 0 failures
test_app: 28 checks, 0 failures
ALL TESTS PASSED
\`\`\`

Now look at how that was built. Open the \`Makefile\` and find three things: the warning flags (\`WARN\`), the sanitizer flags (\`SAN\`), and the rule for \`test_app\`. Which source files does \`test_app\` link that \`test_lock\` does not, and why?

Then build the PC port and talk to it:

\`\`\`
make demo
./build/doorlock
STATUS
PIN 1111
PIN 4921
STATUS
\`\`\`

Type each command and press Enter. You should see the replies \`LOCKED\`, \`DENIED\`, \`OK\` and \`UNLOCKED\`. You should also see a \`[pin] LATCH = 1\` message on stderr when the latch opens, and \`[pin] LATCH = 0\` five seconds later. Stop the program with Ctrl-C.`,
    },
    {
      title: 'Part 2: read the architecture from the tools',
      md: `In the build lesson you saw that \`nm\` shows a module's architecture. Let's use that. Without opening \`src/app.c\`, find out what it depends on:

\`\`\`
gcc -std=c11 -O1 -Iinclude -c src/app.c -o /tmp/app.o
nm /tmp/app.o
\`\`\`

Answer these in your notebook:

- (a) Which symbols are marked \`T\`, and where are they declared?
- (b) Which are \`U\`, and which layer does each belong to?
- (c) Which are lower-case \`b\`, and what does that tell you about who can modify them?

Next, run \`make inspect\` and open \`build/doorlock.map\`. Find the \`.bss\` contribution of the application object. Predict what it becomes if \`APP_RX_FIFO_SIZE\` in \`include/app.h\` changes from 64 to 128. Then change it, rebuild and check your prediction. Change it back when you're done.

Finally, run \`make su\` and identify the function in \`bugs/stack_hog.c\` that could not run on a target whose stack is 256 bytes.`,
    },
    {
      title: 'Part 3a: break it, and read the report',
      md: `The best way to learn to read a sanitizer report is to cause one. In \`src/line_rx.c\` change the length check

\`\`\`c
if (lr->len >= LINE_CAP) {
\`\`\`

to \`>\` and run \`make test\`. You should see the sanitizer stop \`test_line_rx\` with a \`runtime error\` that names \`line_rx.c\` and the line of the store. It stops the program before the test's own checks get a chance to report.

Read the message and answer three questions: which array, which index, and which test was running? (The last \`ran …\` line shows the test before the one that was running.)

Restore \`>=\` and confirm that \`make test\` passes again. Then run \`make bug-demo\` to see the same class of bug in the stand-alone file used in the lesson.`,
    },
    {
      title: 'Part 3b: add a feature test-first',
      md: `Now you add a feature the way the testing lesson described: tests first, code second. Here is the new requirement: **a \`COUNT\` command replies with the number of wrong PIN attempts since the last successful unlock, as a decimal number.**

1. In \`tests/test_app.c\` add a test \`test_count_command\` and register it in \`main\` with \`RUN\`. It should cover: 0 after boot; 2 after two wrong PINs; 0 again after a correct PIN; and the value during lockout. For that last one, decide what the value should be from the requirement's wording before you look at the code.
2. Run \`make test\`. It must **fail**, with \`got "ERR\\n"\`. If it passes, your test is not testing the new command.
3. Implement the command. The count lives in the lock's state, so add an accessor to \`lock.h\`/\`lock.c\` instead of reaching into the struct from \`app.c\`. You also need to format a small number as text without \`printf\`. Write a helper for that, and give the helper its own boundary test.
4. Run \`make test\` until everything is green, old tests included.

The code below is a starting point for the test in step 1:`,
      code: C`static void test_count_command(void)
{
    start();
    send("COUNT\n");     CHECK_STR(fake_tx(), "0\n");
    send("PIN 0000\n");
    send("PIN 0001\n");
    send("COUNT\n");     CHECK_STR(fake_tx(), "2\n");
    send("PIN 4921\n");
    send("COUNT\n");     CHECK_STR(fake_tx(), "0\n");
}`,
      lang: 'c',
      status: 'pseudo',
    },
    {
      title: 'Part 4: port to Bench-MCU',
      md: `The logic is proven on the host. Now you move the application to a microcontroller it has never run on.

In the simulator the whole program has to be one file, so the portable code is pasted below a HAL section that you write. This is the same task as writing \`port/hal_benchmcu.c\`, and you can compare your work with that file afterwards.

Here's what the test bench does. It feeds command lines into UART0's receiver, then checks what is transmitted, the pin directions, the state of \`GPIO_OUT\`, and the relock timeout. For the timeout, the latch must still be open 2500 timer periods after a correct PIN, and it must close once your \`hal_millis\` has counted 5000 ms.

(One difference from the repository file: the lab's board constant is 100 timer ticks per millisecond, where \`port/hal_benchmcu.c\` uses 1000. That lets the simulator cover five seconds.)`,
      blocks: [{ t: 'widget', name: 'c-lab', props: clPortBench }],
    },
    {
      title: 'Part 5 (optional, hardware): bring it up on an ESP32',
      md: `This part needs a board. The files \`port/hal_esp32.c\` and \`port/main_esp32.c\` implement the HAL with the ESP-IDF UART and GPIO drivers.

Before you start, be clear about how far these files have been checked. **They were compiled for the \`esp32\` target with ESP-IDF v6.1 in this repository's environment, and have not been run on a board by the authors.** A clean build proves that the API calls exist and type-check. It proves nothing about pins, levels or timing. If you use a different IDF version, treat the first build as a review exercise and read every API call against that version's documentation.

1. Create an ESP-IDF project (\`idf.py create-project doorlock\`). Copy this example's \`include/\` and \`src/\` into a directory \`shared/\` inside it, and copy the two ESP32 port files into \`main/\`.
2. Replace \`main/CMakeLists.txt\` with the component registration shown below.
3. Check the four pin macros at the top of \`hal_esp32.c\` against your board. Wire the serial adapter and LEDs as in the wiring table above.
4. Run \`idf.py set-target esp32\`, \`idf.py build\`, \`idf.py -p <port> flash\`.
5. Open the *adapter's* port in a terminal at 115200 baud, 8N1, and send \`STATUS\`. Don't use the board's USB port for this, because that one carries the IDF log.

You should see \`LOCKED\`. After \`PIN 4921\` you should see \`OK\`, and the latch LED should light for about five seconds. Measure it with a stopwatch or a logic analyser, and write down what you measured, not what you expected.`,
      code: C`# main/CMakeLists.txt
idf_component_register(
    SRCS         "main_esp32.c" "hal_esp32.c"
                 "../shared/src/app.c" "../shared/src/ringbuf.c"
                 "../shared/src/line_rx.c" "../shared/src/lock.c"
    INCLUDE_DIRS "../shared/include"
    PRIV_REQUIRES esp_driver_uart esp_driver_gpio esp_timer
)`,
      lang: 'cmake',
      status: 'idf-checked',
    },
  ],
  walkthrough: [
    `Let's go through the important lines and see what each one does at the level of memory and hardware.`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'examples/firmware-eng/src/app.c: this function is one pass of the application',
      code: C`void app_poll(void)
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
          lines: '3',
          md: 'The time base is read once per pass. Every decision in this pass then uses the same `now`, so two timeouts cannot disagree about what time it is.',
        },
        {
          lines: '7',
          md: "This loop moves bytes from the HAL into the FIFO. On Bench-MCU each `hal_uart_read` is a load of `UART_STATUS`, a bit test, and a load of `UART_DATA` that pops the hardware's byte. On a port with an RX interrupt this loop finds nothing, and the ISR is the producer.",
        },
        {
          lines: '9-11',
          md: 'This is the consumer side. Each byte goes through the two-state line machine, and only a complete, in-bounds line reaches the command handler.',
        },
        {
          lines: '13',
          md: 'The lock gets a TICK event on every pass. In the states that have no deadline it costs one comparison, and it replaces every delay the blocking version needed.',
        },
        {
          lines: '16-17',
          md: 'These are two register writes per pass (on Bench-MCU: `GPIO_SET` or `GPIO_CLR`). Why write them every pass? Because they are derived from state each time, a glitched or forgotten write is corrected a few microseconds later.',
        },
      ],
    },
    {
      t: 'code',
      lang: 'c',
      status: 'interp',
      caption:
        'examples/firmware-eng/port/hal_benchmcu.c (excerpt): these are the same functions as the part 4 solution, which runs in the course interpreter.',
      code: C`bool hal_uart_read(uint8_t *byte)
{
    if ((UART_STATUS & UART_RX_AVAIL) == 0) return false;
    *byte = (uint8_t)UART_DATA;                  /* reading DATA pops the byte */
    return true;
}

void hal_uart_write(uint8_t byte)
{
    uint32_t guard = TX_WAIT_LIMIT;
    while ((UART_STATUS & UART_TX_READY) == 0) {
        if (--guard == 0) return;                /* transmitter stuck: give up, do not hang */
    }
    UART_DATA = byte;
}

uint32_t hal_millis(void)
{
    if (TIM_STATUS & 1u) {                       /* EXPIRED: one millisecond has elapsed */
        TIM_STATUS = 1u;                         /* write 1 to clear */
        s_ms++;
    }
    return s_ms;
}

void hal_gpio_write(hal_pin_t pin, bool level)
{
    uint32_t bit = (pin == HAL_PIN_LATCH) ? PIN_LATCH_BIT : PIN_LED_BIT;
    if (level) GPIO_SET = bit; else GPIO_CLR = bit;
}`,
      explain: [
        {
          lines: '1-6',
          md: 'This is a non-blocking read. It tests bit 1 of the status register, and only if that bit is set does it read the data register. The order matters: reading `UART_DATA` when nothing is available would return 0, and you could not tell that from a real zero byte.',
        },
        {
          lines: '8-15',
          md: 'Transmit waits for `TX_READY` with a counted guard. If the transmitter never becomes ready, the byte is dropped and the application keeps running. For a console, losing output is better than hanging a lock.',
        },
        {
          lines: '17-24',
          md: "Time is counted by polling the timer's EXPIRED flag and clearing it with a write of 1. This is the simplest way to do it, and it is wrong if the caller ever stays away for more than one period. An interrupt-driven tick removes that weakness.",
        },
        {
          lines: '26-30',
          md: '`GPIO_SET` and `GPIO_CLR` change only the bits you write as 1. There is no read-modify-write of `GPIO_OUT`, so this code cannot undo the work of an interrupt that also drives a pin.',
        },
      ],
    },
  ],
  testing: [
    `**Host (parts 1 to 3).** \`make test\` must end with \`ALL TESTS PASSED\` and exit status 0 (you can check with \`echo $?\`). Treat any sanitizer message as a failure, even if a summary line says 0 failures. After part 3b, \`test_app\` should report more checks than the original 28.

**Negative check.** If you have never seen a test suite fail, you have no proof that it can. So for at least two tests, change the code so that they should fail (for example, set \`LOCK_MAX_BAD\` to 4, or remove the \`'\\r'\` handling). Confirm that the expected test goes red, along with only a plausible set of others, and then restore the code.

**Bench-MCU (part 4).** All four tests in the C lab must pass. The UART transmit text must match exactly. \`GPIO_OUT\` must read \`0x10\` while the latch is open and go back to \`0x00\` by itself after the 5000 ms timeout. It must read \`0x20\` during lockout and \`0x00\` after an explicit \`LOCK\`.

**ESP32 (part 5).** On the adapter's terminal, you should see:

- \`LOCKED\` in reply to \`STATUS\`;
- \`DENIED\`, \`DENIED\`, \`LOCKOUT\` for three wrong PINs, with the lockout LED on;
- \`LOCKOUT\` in reply to the correct PIN during the next 30 s.

With a logic analyser on the latch pin, you should see a high pulse of about 5 s after a correct PIN. These are expectations from the code, not measurements made by the authors.`,
  ],
  troubleshooting: [
    {
      symptom: '`make test` fails to link with "cannot find -lasan" or "libubsan"',
      cause:
        'The sanitizer run-time libraries are not installed. You see this often on minimal containers and with some MinGW toolchains.',
      fix: 'Install them (the `libasan`/`libubsan` packages matching your GCC version), or use Clang: `make CC=clang test`. As a last resort, run once with `make SAN= test` to check the logic. Keep in mind that memory errors are then unchecked.',
    },
    {
      symptom: 'The test output stops after a `ran …` line with `runtime error:` or `AddressSanitizer:`',
      cause: 'A sanitizer found undefined behaviour or a bad memory access in the test that was running next.',
      fix: 'Read the first file:line in the report. That is the faulting access. The stack trace below it shows you which test called it.',
    },
    {
      symptom: '`./build/doorlock` prints nothing when you type',
      cause:
        'A command is only processed when a newline arrives, and a terminal sends the line when you press Enter. The other possibility is that the command is longer than 24 characters and was discarded.',
      fix: 'Press Enter after each command, and check for trailing spaces. `STATUS` is a good first command to try.',
    },
    {
      symptom: 'Part 3b: the new test passes before you implement anything',
      cause:
        'Either the test was not added to `main` with `RUN`, or it compares against the reply that the unknown-command path already gives.',
      fix: 'Confirm that the test name appears in the `ran …` output, and that the test expects a number, not `ERR`.',
    },
    {
      symptom: 'Part 4: UART output is empty or missing characters',
      cause:
        'Either `UART_CTRL` ENABLE was not set in `hal_init`, or `hal_uart_write` writes `UART_DATA` without waiting for `TX_READY`.',
      fix: 'Set bit 0 of `UART_CTRL`. Before each write, poll `UART_STATUS & UART_TX_READY`, with a bounded count.',
    },
    {
      symptom: 'Part 4: replies are correct but the `GPIO_OUT` check fails',
      cause: 'Either the pins were never made outputs (`GPIO_DIR`), or the wrong bit is being written for a pin role.',
      fix: 'Set bits 4 and 5 of `GPIO_DIR` in `hal_init`. Map `HAL_PIN_LATCH` to bit 4 and `HAL_PIN_LED` to bit 5.',
    },
    {
      symptom: 'Part 4: the simulator stops with "probably an infinite loop", or the latch closes far too early',
      cause:
        'Both symptoms mean time is wrong. If `hal_millis` never advances (timer not enabled, no auto-reload, EXPIRED never tested), the latch never relocks and the loop never ends. If it adds one on every call, or never clears EXPIRED, 5000 "milliseconds" pass in a fraction of the real time.',
      fix: 'In `hal_init`, write `TIM_LOAD` and set ENABLE and AUTO_RELOAD in `TIM_CTRL`. In `hal_millis`, count one millisecond only when `TIM_STATUS` bit 0 is set, and clear the flag by writing 1 to it.',
    },
    {
      symptom: 'Part 5: garbage characters on the terminal',
      cause:
        "The baud rate or format does not match, or the terminal is attached to the board's console port, which carries the bootloader and IDF log.",
      fix: "Use the adapter's port at 115200 8N1. If the text is still garbled, check that both sides share ground.",
    },
    {
      symptom: 'Part 5: nothing received and no reply',
      cause: 'TX and RX are not crossed, or the pins you chose are already in use on your board.',
      fix: "The adapter's TX goes to the ESP32 RX pin and vice versa. Check the board's schematic for the pins. The Protocols section's `protocol-debug` tool has this fault as a scenario.",
    },
    {
      symptom: 'Part 5: build fails on an include or a `PRIV_REQUIRES` name',
      cause:
        'Driver component names and header locations have changed between ESP-IDF major versions. (In older v5 releases the UART and GPIO drivers were part of a single `driver` component instead of `esp_driver_uart` and `esp_driver_gpio`.) The port was built with v6.1 only.',
      fix: 'Look up the UART, GPIO and esp_timer pages for your IDF version, and adjust the includes and component names to match. This is the review that the step asked you to do.',
    },
  ],
  challenge: [
    `These are open problems for you to take further. No solutions are given for them.

1. **Interrupt-driven receive on Bench-MCU.** Change your part 4 port so that the UART RX interrupt (\`UART_CTRL\` bit 1, \`irq_attach(IRQ_UART_RX, …)\`) calls \`rb_put\`, and \`hal_uart_read\` always returns false. The portable code must stay untouched. What has to be true of \`rb_head\` and \`rb_tail\` for this to be safe, and is it?
2. **Binary framing.** Replace the text protocol with length-prefixed frames that carry a start byte, a command, a length, a payload and a CRC-8. Write the parser as an explicit state machine, and write a test for every malformed frame you can think of. Keep the lock and the HAL unchanged.
3. **A fault-injecting fake.** Extend \`hal_fake.c\` so that a test can make the next N calls to \`hal_uart_write\` drop their byte, and can deliver received bytes one per poll. Then find out whether any existing test depended on the fake being kind.
4. **Stack budget.** Use \`-fstack-usage\` on \`src/*.c\` to compute the deepest call path of \`app_poll\` on the host. If you have an Arm toolchain installed, repeat with \`arm-none-eabi-gcc -mcpu=cortex-m0plus -mthumb -Os\` and compare the result with the 256-byte stack of the 2026 eCTF reference design.
5. **Persistence.** Make the bad-attempt counter survive a reset, so that power-cycling does not clear a lockout. You will need to extend the HAL with storage functions and give the fake a way to simulate a power cut between two writes. You also have to decide what the lock should do if the stored value is corrupt.`,
  ],
  quiz: [
    {
      q: 'In this lab, which file had to be written to move the application from the PC to Bench-MCU?',
      kind: 'arch',
      choices: [
        {
          t: 'Only the HAL implementation; `src/` was reused unchanged',
          ok: true,
          why: 'The application calls five functions declared in `hal.h`. A new target supplies those five, and nothing else changes. That is why the host tests still describe the behaviour of the ported code.',
        },
        {
          t: 'The state machine, because timers differ between targets',
          why: 'The state machine is handed the time as a parameter and never touches a timer. How the time is obtained is something only the HAL knows.',
        },
        {
          t: 'The ring buffer, because Bench-MCU is 32-bit and the PC is 64-bit',
          why: 'The buffer uses fixed-width types (`uint8_t`, `uint16_t`), so it behaves identically on both.',
        },
        {
          t: 'All of them: firmware must be rewritten for each MCU',
          why: 'That is what happens when logic and register access are mixed together. The HAL exists to keep them apart.',
        },
      ],
    },
    {
      q: "You change `>=` to `>` in the line receiver and run `make test`. The sanitizer aborts before the test's own `CHECK` reports anything. Why is that the better outcome?",
      kind: 'concept',
      choices: [
        {
          t: 'It reports the faulting store itself; the test might notice a wrong result later, or nothing',
          ok: true,
          why: 'An overflow by one byte often leaves the results intact. The sanitizer checks the access itself, so it catches the bug whether or not the damage is visible.',
        },
        {
          t: 'Because a sanitizer report is shorter and easier to read than a list of failed checks',
          why: 'A sanitizer report is usually the longer of the two. What it gives you is precision: the file, the line and the object that was overrun.',
        },
        {
          t: 'It is not better: a test run should always finish so that every failing check gets reported',
          why: 'Once memory is corrupted, you cannot trust any result that comes after it. Stopping at the first invalid access is the safer behaviour.',
        },
      ],
    },
    {
      q: 'In part 3b the instructions insist that the new test must fail before you implement `COUNT`. What would a pass at that point most likely mean?',
      kind: 'concept',
      choices: [
        {
          t: 'The test is not being run at all, or it does not check what you think it checks',
          ok: true,
          why: 'A test that cannot fail gives you no evidence. When you see it go red first, you know it is wired in and that it reacts to the missing behaviour.',
        },
        {
          t: 'The feature already exists somewhere in the command handler',
          why: 'The command handler replies `ERR` to unknown commands. A correct test that expects a number cannot pass against that reply.',
        },
        {
          t: 'The compiler optimised the new test away because nothing uses its result',
          why: 'The test has observable output and side effects, and the optimiser does not remove code like that.',
        },
      ],
    },
    {
      q: "The Bench-MCU `hal_millis` counts one millisecond each time it is called and finds the timer's EXPIRED flag set. Under what condition does time run slow?",
      kind: 'code',
      choices: [
        {
          t: 'When more than one timer period elapses between two calls',
          ok: true,
          why: 'A single flag cannot tell you how many times the timer expired. If the main loop stalls for 3 ms, only one millisecond gets added.',
        },
        {
          t: 'Whenever the UART is transmitting, because the transmitter shares the timer clock',
          why: 'Transmitting does not affect the timer in itself. What matters is how long the main loop spends away from `hal_millis`.',
        },
        {
          t: 'Never: the timer hardware keeps exact time, whatever the software does',
          why: 'The timer hardware does keep exact time. The software count comes from polling its flag, though, and polling can miss expiries.',
        },
      ],
    },
    {
      q: 'Why does `test_app.c` link `port/hal_fake.c` while `test_lock.c` links no HAL at all?',
      kind: 'arch',
      choices: [
        {
          t: '`lock.c` takes events and time as parameters; `app.c` calls the HAL, so one must be linked',
          ok: true,
          why: 'You can see it in the dependency lists (the `U` symbols in `nm`). `lock.o` needs nothing external, and `app.o` needs the five `hal_` functions.',
        },
        {
          t: 'The lock test is a quick smoke test, so the Makefile leaves the HAL out to save build time on every run',
          why: 'What gets linked depends on what a module references. How important its tests are plays no part.',
        },
        {
          t: 'A HAL can be linked into only one program per project, and `test_app` already uses it',
          why: 'Each test is a separate program with its own link. Any of them could link a HAL if its code needed one.',
        },
      ],
    },
  ],
  requirements: {
    functional: [
      'R1: in the LOCKED state, `PIN <correct>` replies `OK` and drives the latch output high.',
      'R2: the latch output goes back low 5000 ms after it opened, or immediately on `LOCK`.',
      'R3: after three consecutive wrong PINs, the device replies `LOCKOUT`, turns the LED on and refuses every PIN for 30 000 ms.',
      'R4: a line longer than 24 characters produces no reply and has no effect on the line that follows it.',
      'R5: no function that the main loop calls is allowed to block.',
    ],
    security: [
      'S1: during lockout, the correct PIN is refused as well.',
      'S2: the time taken to compare a PIN does not depend on how many of its leading characters are correct.',
      'S3: no sequence of input writes outside any buffer (you check this under ASan/UBSan on the host).',
      'S4: if a state variable is corrupted, the lock ends up in the LOCKED state.',
    ],
  },
  rubric: [
    {
      criterion: 'Host tests',
      points: 20,
      evidence: 'Your `make test` output, built with sanitizers and ending in ALL TESTS PASSED.',
    },
    {
      criterion: 'Reading the architecture',
      points: 15,
      evidence:
        'Your notebook answers for part 2: the T/U/b symbols classified by layer, and the .bss change you predicted next to the one you measured.',
    },
    {
      criterion: 'Interpreting the sanitizer report',
      points: 15,
      evidence: 'The report from part 3a, with the faulting line, the array and the index identified.',
    },
    {
      criterion: 'Test-first feature',
      points: 25,
      evidence:
        'The failing test output from before you implemented the command, then the passing run. An accessor in lock.h instead of direct struct access. A boundary test for the number formatter.',
    },
    {
      criterion: 'Bench-MCU port',
      points: 25,
      evidence: 'All four C-lab tests pass, and the portable section is unmodified.',
    },
  ],
};

export default [lab];
