// Capstone 1: smart embedded device.
const lab: Lab = {
  id: 'cap-1',
  title: 'Capstone 1: a smart embedded device',
  kind: 'Capstone',
  minutes: 600,
  summary:
    'You specify, budget, build and test one ESP32 device that combines sensors, GPIO, a bus and a display on a single chip.',
  skills: ['cap-method', 'cap-blockdiagram', 'cap-integrate'],
  requires: ['esp32', 'protocols'],
  objectives: [
    'Turn a one-paragraph brief into a numbered list of requirements that can each be tested.',
    'Produce a block diagram, a pin budget and a task/timing budget before you write any application code.',
    'Integrate at least one I2C or SPI sensor, one analogue input, buttons, an output actuator and a display on one ESP32.',
    'Structure the firmware as tasks that pass data to each other through queues, with no shared globals.',
    'Run a written test plan and record a pass or a fail against every requirement.',
  ],
  hardware: [
    'An ESP32 development board you own (original ESP32, ESP32-S3 or ESP32-C3; the pin rules below differ between them)',
    'One digital sensor on I2C or SPI (for example a temperature/humidity or light sensor) and its datasheet',
    'One analogue source for the ADC (potentiometer, or a thermistor/LDR in a divider)',
    'Two push buttons, two LEDs with series resistors, one actuator (buzzer or small load behind a transistor)',
    'A small display: I2C OLED, SPI TFT or a character LCD — your choice, and you must justify it',
    'Breadboard, jumper wires, multimeter; a logic analyser is strongly recommended',
  ],
  software: [
    'ESP-IDF (install the current stable release; note the exact version in your report)',
    'A serial terminal (`idf.py monitor`)',
    'sigrok/PulseView if you have a logic analyser',
    'Without a board: the Workbench widgets for the design work; the build and test milestones then stay open until you have hardware',
  ],
  background: [
    `You've already built every part of this device on its own in the ESP32 projects. What's new is that the parts now have to share one chip: one set of pins, one 3.3 V rail, one scheduler, one heap.

That sharing is where integration goes wrong. The problem is rarely inside any single driver. It's in the resources that sit between drivers.

Here is the brief: **build a device that senses its surroundings, shows what it senses, reacts to it, and lets a person configure it with buttons.** A thermostat, a plant monitor, a light-level alarm and a bench power monitor all fit. Choose one and make it specific.`,
    {
      t: 'callout',
      kind: 'why',
      md: `The brief is vague on purpose. Deciding what the device is, and what "works" means for it, is your first graded deliverable.`,
    },
    `### Pin rules you must design around

Not every pin can do every job, so you need the restrictions in front of you before you assign anything. On the **original ESP32** there are four to design around:

- GPIO34 to GPIO39 are input-only and have no software pull-ups or pull-downs.
- GPIO0, 2, 5, 12 and 15 are **strapping pins**: the chip samples their levels at reset to decide how to boot.
- GPIO6 to GPIO11 are normally wired to the module's SPI flash.
- ADC2 pins cannot be used while Wi-Fi is in use, so put analogue inputs on ADC1.

The S3 and C3 have different pin maps and different strapping pins. Before assigning anything, look up the GPIO page of the ESP-IDF documentation for *your* chip and the pinout of *your* board.`,
    {
      t: 'widget',
      name: 'platform-compare',
      caption:
        'Use this to justify your platform choice in the report. The question to answer is which of its properties your device actually needs.',
    },
  ],
  diagram: [
    {
      t: 'ascii',
      text: String.raw`
                +-----------------------------------+
  buttons ----->| GPIO in (pull-up, interrupt)      |
  pot/divider ->| ADC1 channel                      |-----> LEDs (GPIO out)
                |            ESP32                  |-----> actuator (GPIO/LEDC via transistor)
  sensor <----->| I2C or SPI controller             |<----> display (same bus or a second one)
                |                                   |-----> UART0: log / test console
                +-----------------------------------+
                   3V3 and GND common to everything`,
      caption:
        'A reference block diagram to start from. Redraw it for your own device, with real part names and bus addresses.',
    },
    {
      t: 'ascii',
      text: String.raw`
Pin budget template (fill in before wiring)

Signal        Pin   Direction  Peripheral    Checked against
------------  ----  ---------  ------------  ---------------------------------
I2C SDA       ?     bidir      I2C0          not strapping, has pull-up to 3V3
I2C SCL       ?     out        I2C0          not strapping, has pull-up to 3V3
ADC input     ?     in         ADC1_CHx      ADC1 (not ADC2 if Wi-Fi is used)
Button A      ?     in         GPIO + IRQ    pull-up available on this pin?
Button B      ?     in         GPIO + IRQ    pull-up available on this pin?
LED 1         ?     out        GPIO          not input-only
Actuator      ?     out        LEDC channel  level at reset is safe for the load
Console TX/RX board default    UART0         left free`,
      caption:
        'Treat a pin as assigned only once you have checked its last column against the documentation for your chip.',
    },
    {
      t: 'ascii',
      text: String.raw`
 sensor_task --(reading)--> [queue] --> control_task --(state)--> [queue] --> display_task
 button ISR --(event)----> [queue] ------^                    actuator <-----'
`,
      caption: `One reasonable task structure. All data flows through queues, and no task reads another task's variables.`,
    },
  ],
  steps: [
    {
      title: 'Milestone 0: requirements',
      md: `Start on paper. Write 6 to 10 numbered functional requirements. Each one needs a number or a yes/no observation in it, and next to each you write the test that decides it.

Include at least one timing requirement (how stale may the display be, how fast must a button respond) and at least one fault requirement (what the device does when the sensor is unplugged).

Then have someone else read the list. If they can't tell how to test an item, rewrite it.`,
    },
    {
      title: 'Milestone 1: block diagram and budgets',
      md: `Now decide where everything goes. Redraw the block diagram for your parts, and fill in the pin budget.

Add a power budget. Take the worst-case current of every part on the 3.3 V rail from its datasheet, add them up, and compare the total with what your board's regulator can supply (check the regulator's datasheet for that figure).

Add a task table as well. For each task give its name, its period or trigger, its priority, what it blocks on, and its deadline.`,
    },
    {
      title: 'Milestone 2: prove the riskiest link first',
      md: `Which single connection are you least sure of? It's usually the sensor and the display sharing a bus. Whichever it is, prove it now with the smallest possible program, before anything else depends on it.

If both parts are on I2C, confirm that their addresses differ and that a bus scan finds both.`,
      blocks: [
        {
          t: 'widget',
          name: 'i2c-visualizer',
          props: { device: 'scan' },
          caption:
            'This is a simulation. It shows what a bus scan looks like on the wire, including the missing pull-up fault, which is the one you are most likely to meet.',
        },
      ],
    },
    {
      title: 'Milestone 3: inputs with defined behaviour',
      md: `Bring up the buttons with debouncing, and the ADC with a conversion to engineering units. Before you code either, decide and write down three things: what counts as a press, what a long press does, and how many ADC samples you average and why. The ISR should do nothing except post an event.

Let's read the handler below one piece at a time.

\`arg\` is whatever pointer you passed when you attached the handler to the pin. You call \`gpio_install_isr_service(0)\` once, then \`gpio_isr_handler_add(pin, button_isr, (void *)pin)\` for each button. Because the pin number arrives in \`arg\`, one handler serves both buttons.

\`xQueueSendFromISR\` copies the pin number into the queue without ever blocking. The cost of never blocking is that if the queue is full, the event is dropped. If a lost press matters to your requirements, check the return value and count the failures in a counter.

\`woken\` is set when the post made a higher-priority task ready to run. When that happens, \`portYIELD_FROM_ISR()\` makes the scheduler switch to that task as the interrupt returns, so the task doesn't have to wait for the next tick.`,
      code: String.raw`static QueueHandle_t s_events;   /* created in app_main with xQueueCreate(8, sizeof(uint32_t)) */

static void IRAM_ATTR button_isr(void *arg)
{
    uint32_t pin = (uint32_t)(uintptr_t)arg;
    BaseType_t woken = pdFALSE;
    xQueueSendFromISR(s_events, &pin, &woken);   /* never block, never print in an ISR */
    if (woken) portYIELD_FROM_ISR();
}`,
      lang: 'c',
      status: 'idf-checked',
    },
    {
      title: 'Milestone 4: display and control logic',
      md: `Bring up the display first. Then write the control logic as an explicit state machine, with states such as IDLE, ALARM and CONFIG.

Draw the states and the transitions between them before you code them. Every button event and every sensor threshold should appear as an arrow on that drawing. If one doesn't, you haven't yet decided what it does.`,
      blocks: [
        {
          t: 'widget',
          name: 'state-machine',
          props: { machine: 'door-lock' },
          caption:
            'This is a different device, but the technique is the same one you need: states, events, and the C switch statement they turn into.',
        },
      ],
    },
    {
      title: 'Milestone 5: integrate as tasks',
      md: `Move each concern into its own task, and connect the tasks with queues. Set priorities from deadlines, not from how important a task feels: the task with the tightest deadline needs to run first.

Then add a way to observe the system from outside. A UART console command or a periodic log line will do, as long as it reports the state, the last reading, the queue depths and each task's stack high-water mark. Your test plan depends on being able to see these.`,
    },
    {
      title: 'Milestone 6: fault behaviour',
      md: `Implement what your fault requirement says. A sensor read that fails must produce a visible, defined state, for example "SENSOR?" on the display and the actuator off. It must not produce a stale number or a reset.

To get there, check every driver return value on the path from the sensor to the display. A return value you ignore is a failure the device can't react to.`,
    },
    {
      title: 'Milestone 7: run the test plan and write up',
      md: `Run every test and record the result. For each failure, either fix it or document it explicitly. Don't leave one out.

Your report contains the requirements, the diagrams, the budgets, the decisions below with your reasoning, and the test table.`,
    },
  ],
  walkthrough: [
    `You owe a written answer to each of these four questions. None of them has a single correct choice. What I'm looking for is a choice you can justify.

- **Which bus for the display?** Sharing the sensor's I2C bus saves pins, but it couples the two parts: a long display update delays a sensor read. A separate SPI display is faster, and it costs you four or more pins.
- **Polling or interrupts for the buttons?** Interrupts respond sooner, but they bring debouncing and the ISR rules with them. A 10 ms polling task is simpler and is often fast enough. Which of your requirements decides it?
- **How do tasks share data?** Queues copy data and make it obvious who owns what. A mutex-protected struct is cheaper for large data, but it adds a lock that every reader has to respect.
- **What happens at reset?** Between reset and the moment your GPIO configuration runs, the pins are in their default state. Is the actuator off during that window? And what decides that: a pull-down resistor, or luck?`,
    {
      t: 'callout',
      kind: 'decision',
      md: `If two choices both satisfy the requirements, pick the one that's easier to test, and say that's why you picked it. "Simpler to verify" is a legitimate engineering reason.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      md: `A mistake to avoid: assigning the actuator or an LED to a strapping pin. The external circuit can then pull the pin to the wrong level at reset, and the board boots into the wrong mode or doesn't boot at all. What makes this one confusing is that it only happens when your hardware is attached.`,
    },
  ],
  testing: [
    `Build a table with one row per requirement. Each row has the requirement's ID, the test procedure, the observation you expect, the result, and the evidence (a log excerpt, a photo, a capture). The rows below must appear in your table in some form.

| Test | Procedure | You should see |
|---|---|---|
| Sensor accuracy | Compare your reading against a reference (a second sensor, a thermometer, a known voltage) | The two agree within the tolerance you derived from the datasheet |
| Display staleness | Change the input abruptly and time how long the screen takes to follow | The screen updates within the limit you stated |
| Button response | Press, long-press, then press rapidly 20 times, reading an event counter from the console | Exactly one event per press, so the counter equals the number of presses |
| Threshold and hysteresis | Move the input slowly up through the threshold, hold it just above, then bring it slowly back down | One actuator change on the way up, none while you hold it, and one on the way down at the lower value you stated |
| Sensor fault | Unplug the sensor while the device is running | The defined fault state appears within the time you stated, and the device recovers when you reconnect the sensor |
| Soak | Run for at least one hour, logging uptime, free heap and stack high-water marks every minute | Uptime never restarts, and the minimum free heap and every high-water mark are the same at 60 minutes as at 10 minutes |
| Reset safety | Hold reset, release it, and watch the actuator | The actuator never activates during boot |

If you don't have a board yet, complete milestones 0 and 1 and the design half of milestone 4, and mark the remaining tests "not run". Do not describe expected results as if you had observed them.`,
  ],
  troubleshooting: [
    {
      symptom: `The board won't boot, or won't enter flashing mode, once your circuit is attached`,
      cause: 'Your circuit is driving a strapping pin at reset, so the chip reads the wrong boot setting.',
      fix: 'Disconnect your signals one at a time until the board boots, which tells you which one it is. Then move that signal to a non-strapping pin and update the pin budget.',
    },
    {
      symptom: 'The sensor works alone, but fails when you add the display to the same I2C bus',
      cause:
        'There are three usual suspects: the two devices have the same address; the two sets of pull-ups together make the pull-up too strong, or there is no pull-up at all; or two drivers are each creating the bus.',
      fix: 'Scan the bus and measure the idle level of SDA and SCL. In the firmware, create the bus once and add both devices to it.',
    },
    {
      symptom: 'ADC readings jump when Wi-Fi is enabled',
      cause: 'Either the input is on an ADC2 pin (original ESP32), or it is picking up supply noise.',
      fix: 'Move the input to ADC1, average several samples, and decouple the analogue source close to the pin.',
    },
    {
      symptom: 'An occasional reset, with a stack overflow or watchdog message in the log',
      cause: 'Either a task stack was sized by guesswork, or a task never blocks.',
      fix: 'Read the stack high-water marks and resize the stacks from what they show. Also make sure every task loop blocks on a queue or a delay.',
    },
    {
      symptom: 'The display shows the right value, but lags by seconds',
      cause:
        'Either you redraw the full screen on every update, or the display task is waiting behind a slow sensor read on a shared bus.',
      fix: 'Redraw only what changed. And measure how long each bus transaction takes before you choose task periods.',
    },
  ],
  challenge: `Add a low-power requirement and meet it. That means three things: state an average-current target, choose a sleep strategy, and measure the result with a meter.

Then explain which of your original requirements had to change to make it possible (wake latency, display behaviour, sampling rate), and why that trade is acceptable for your device.`,
  quiz: [
    {
      q: 'On an original ESP32 you need a button input with the internal pull-up. Which assignment is a design error?',
      kind: 'circuit',
      choices: [
        {
          t: 'GPIO35 with the internal pull-up enabled',
          ok: true,
          why: 'Correct. GPIO34 to GPIO39 are input-only and have no software pull-ups, so enabling one does nothing and the pin floats unless you add an external resistor.',
        },
        {
          t: 'GPIO27 with the internal pull-up enabled',
          why: `This is an ordinary GPIO that supports a pull-up, and it isn't a strapping pin, so there's nothing wrong with it.`,
        },
        {
          t: 'GPIO35 with an external 10 kΩ resistor to 3.3 V',
          why: 'An external pull-up is how you give an input-only pin a defined level, so this works.',
        },
      ],
    },
    {
      q: 'Why should a button ISR only post an event to a queue?',
      kind: 'arch',
      choices: [
        {
          t: `Time spent in an ISR delays every other interrupt and task, and an ISR must not block`,
          ok: true,
          why: `Correct. If you keep the ISR to a few instructions, you put a bound on how much it can disturb everything else's timing, and the real work moves to a task, where it's allowed to block.`,
        },
        {
          t: `An ISR cannot read GPIO levels reliably, so the pin has to be sampled later by a task`,
          why: `An ISR can read a pin perfectly well. What's restricted is how long it runs and what it's allowed to call.`,
        },
        {
          t: `Posting to a queue is what tells the scheduler that the ISR has finished`,
          why: `An ISR returns on its own. The queue is a way to hand data to a task, and returning doesn't depend on it.`,
        },
      ],
    },
    {
      q: 'Your sensor is unplugged and the display keeps showing the last good reading. Which requirement type did you fail to write?',
      kind: 'concept',
      choices: [
        {
          t: `A fault requirement stating the visible behaviour when a sensor read fails`,
          ok: true,
          why: `Correct. With no stated fault behaviour, nobody decided what should happen, so you got the default: a stale value that looks valid.`,
        },
        {
          t: `A timing requirement stating how quickly a button press must be handled`,
          why: `Button timing has nothing to do with how the device presents a sensor failure.`,
        },
        {
          t: `A power budget showing the sensor's supply current against the regulator's limit`,
          why: `A power budget is about supply current. It says nothing about what the firmware does when a read fails.`,
        },
      ],
    },
    {
      q: 'Sensor and display share one I2C bus. A full display refresh takes longer than the sensor period. What is the cleanest fix?',
      kind: 'arch',
      choices: [
        {
          t: `Measure both transactions, then shorten the refresh or relax the sensor period`,
          ok: true,
          why: `Correct. This is a timing-budget problem, so you solve it with measurements and a budget that adds up.`,
        },
        {
          t: `Raise the sensor task to the highest priority so that its read pre-empts the display refresh`,
          why: `Priority doesn't let two transactions use one bus at the same time. The sensor read still has to wait until the bus is free.`,
        },
        {
          t: `Remove the bus mutex so that the sensor read no longer waits for the refresh`,
          why: `If two transactions interleave on one bus, both are corrupted. The lock is what keeps the bus usable.`,
        },
      ],
    },
  ],
  requirements: {
    functional: [
      'FR-1: your device measures at least one quantity through a digital bus sensor and at least one through the ADC, and reports each in engineering units.',
      'FR-2: the display shows the current readings and the device state, and is never staler than a limit that you state.',
      'FR-3: two buttons let a user change at least one setting, and each press produces exactly one event.',
      'FR-4: an actuator responds to a configurable threshold, with hysteresis.',
      'FR-5: a failed sensor read produces a defined, visible fault state, and the device recovers when the sensor returns.',
      'FR-6: the actuator stays inactive from reset until your application has decided otherwise.',
      'FR-7: the device runs for one hour without a reset or a stack overflow, and its minimum free heap at 60 minutes equals the value at 10 minutes.',
    ],
  },
  rubric: [
    {
      criterion: 'Requirements',
      points: 15,
      evidence:
        'A numbered list that you wrote before the build (dated or committed first). Every item has a number or a yes/no observation and a named test, and the list includes one timing requirement and one fault requirement.',
    },
    {
      criterion: 'Block diagram and pin budget',
      points: 15,
      evidence:
        'A diagram that names your real parts, and a pin table in which you have checked each pin against the chip and board documentation.',
    },
    {
      criterion: 'Power and timing budgets',
      points: 10,
      evidence:
        'The sum of the currents from the datasheets, set against the regulator limit, and a task table with periods, priorities and deadlines.',
    },
    {
      criterion: 'Working integration',
      points: 25,
      evidence:
        'For each of FR-1 to FR-7, a console log excerpt, photo or capture taken from the board that shows the requirement being met. Mark any row you did not run on hardware as not run. Those rows score nothing here.',
    },
    {
      criterion: 'Firmware structure',
      points: 10,
      evidence: 'Your source, showing tasks, queues, checked return values and an explicit state machine.',
    },
    {
      criterion: 'Test results',
      points: 15,
      evidence: 'Your completed test table, with evidence for every row, including the fault and soak tests.',
    },
    {
      criterion: 'Design reasoning',
      points: 10,
      evidence: 'Your written answers to the four design questions, each with the requirement that decided it.',
    },
  ],
};

export default {
  skills: [],
  lessons: [],
  labs: [lab],
  glossary: [],
  troubleshooting: [],
  refs: [
    {
      org: 'Espressif',
      title: 'ESP-IDF GPIO reference for the original ESP32 (pin restrictions)',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/gpio/esp32.inc',
    },
  ],
} satisfies SectionPart;
import type { Lab } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';
