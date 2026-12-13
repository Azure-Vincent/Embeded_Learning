// Capstone 3: RTOS-based application with measured timing.
const lab: Lab = {
  id: 'cap-3',
  title: 'Capstone 3: an RTOS application with measured timing',
  kind: 'Capstone',
  minutes: 540,
  summary:
    'You build a multitasking application with queues, synchronisation and interrupts, and then you measure its jitter, its stack headroom and how well it keeps its deadlines.',
  skills: ['cap-method', 'cap-rtos-measure'],
  requires: ['rtos'],
  objectives: [
    'Break an application down into tasks, each with a stated period, deadline and priority.',
    'Pass data between ISRs and tasks with queues and notifications, and protect each shared resource with the right primitive.',
    'Instrument the system so that you can measure period jitter, response time and deadline misses.',
    'Size the task stacks from high-water marks that you have measured.',
    'Create a timing fault on purpose, observe it, and then fix it by design.',
  ],
  hardware: [
    'An ESP32 development board you own',
    'A button and an LED; one periodic data source (a sensor from capstone 1, or a hardware timer if you have none)',
    'Logic analyser or oscilloscope for independent timing measurement (recommended; the firmware can self-measure without one)',
  ],
  software: [
    'ESP-IDF with its FreeRTOS port',
    'A serial terminal and a way to save logs',
    'A spreadsheet or script to turn logged timestamps into min/mean/max and a histogram',
  ],
  background: [
    `A **real-time requirement** is a statement about time that the system can violate. For example: "the control loop runs every 10 ms, and each run finishes within 2 ms of its release."

How do you know whether your system meets a statement like that? You can't reason your way to the answer. It's an experimental question, and you answer it by measuring. That's why this capstone is graded on measurements.

Here is the brief: **an application with at least four tasks and one interrupt source, where at least one task has a hard period and deadline that you state, measure and defend.** The classic shape is a data logger with a fast sampling task, a slow reporting task, a user-interface task and a low-priority housekeeping task.`,
    `### Three numbers you will report

Your results come down to three measurements, so let's be exact about what each one means.

- **Jitter** is the variation in when a periodic task actually starts, compared with when it should start. Report the minimum, the maximum and the distribution. Never report only the mean.
- **Deadline adherence** is the number of activations that finished before their deadline, out of all activations. One miss in a million is a different system from zero misses.
- **Stack high-water mark** is the smallest amount of stack a task has ever had free. FreeRTOS reports it through \`uxTaskGetStackHighWaterMark\`. Be careful with the unit, because it depends on the port. ESP-IDF's FreeRTOS reports **bytes** (and takes stack sizes in bytes), where the standard FreeRTOS documentation speaks of words. State the unit beside every number you report.`,
    {
      t: 'callout',
      kind: 'hw',
      md: `ESP-IDF runs FreeRTOS on two cores on the original ESP32 and the S3, and on one core on the C3 and C6. This matters for your locking. On a two-core chip, two tasks really can run at the same moment, so a "critical section by priority" argument that holds on one core is wrong there. State which chip you used and whether you pinned tasks to a core.`,
    },
    {
      t: 'widget',
      name: 'rtos-scheduler',
      props: { scenario: 'preemptive' },
      caption:
        'This is a simulation. Enter your task set (periods, run times, priorities) and see whether it is schedulable before you build it.',
    },
  ],
  diagram: [
    {
      t: 'ascii',
      text: String.raw`
  timer/GPIO ISR --notify--> [sample_task  prio high, period T1, deadline D1]
                                   | queue (samples)
                                   v
                             [process_task prio mid]  --mutex--> shared log buffer
                                   | queue (results)                ^
                                   v                                |
  button ISR --queue-->      [ui_task      prio mid-low] -----------'
                             [house_task   prio low: stats, stack marks, watchdog]`,
      caption:
        'A reference architecture. Your own diagram needs to show the same information: each task, its trigger, its priority, and every queue and lock.',
    },
    {
      t: 'ascii',
      text: String.raw`
Task table (fill in, then compare against measurements)

Task      Trigger      Period   Deadline  Priority  Worst run time  Blocks on
--------  -----------  -------  --------  --------  --------------  ----------
sample    timer        ?        ?         ?         measured: ?     notify
process   queue        -        ?         ?         measured: ?     queue, mutex
ui        queue        -        ?         ?         measured: ?     queue
house     delay        ?        -         ?         measured: ?     delay`,
      caption:
        'The "worst run time" column starts out as your estimate. By the end of the capstone it holds a measurement.',
    },
  ],
  steps: [
    {
      title: 'Milestone 0: timing requirements',
      md: `State each timing requirement as three numbers: a period, a deadline and the jitter you'll tolerate. Say where the numbers come from, for example the physics of what you sample, or human perception for the UI. State the miss rate you'll accept as well.

Then check the tick rate configured in your project. With tick-based delays, a task can't be released more precisely than one tick. So decide now whether your fastest task needs a hardware timer instead.`,
    },
    {
      title: 'Milestone 1: skeleton with a periodic task',
      md: `Create the tasks as empty loops that block correctly. Make the periodic task use an absolute-time delay, so that its period doesn't drift with its own run time.

Let's go through the code below. \`last\` holds the tick count of the previous release. \`vTaskDelayUntil\` blocks the task until \`last + 10 ms\`, and then advances \`last\` by exactly that amount. So each release is computed from the previous *release*, not from when the body happened to finish.

\`esp_timer_get_time()\` reads a 64-bit microsecond counter driven by a hardware timer. That's finer than the tick, which is why you can use it to measure how late a release was.

Now check the arithmetic against your own configuration. ESP-IDF's default tick rate (\`CONFIG_FREERTOS_HZ\`) is 100 Hz, so a tick is 10 ms. That makes \`pdMS_TO_TICKS(10)\` a single tick, and no tick-based period can be shorter or finer than that unless you change the setting.`,
      code: String.raw`static void sample_task(void *arg)
{
    TickType_t last = xTaskGetTickCount();
    for (;;) {
        vTaskDelayUntil(&last, pdMS_TO_TICKS(10));  /* next release = previous release + 10 ms */
        int64_t t = esp_timer_get_time();           /* microseconds since boot */
        record_release(t);                          /* your instrumentation, see milestone 2 */
        do_sample();
        record_finish(esp_timer_get_time());
    }
}`,
      lang: 'c',
      status: 'idf-checked',
    },
    {
      title: 'Milestone 2: instrumentation before features',
      md: `Build the measuring equipment first, before any features. For each timed task, record the release time and the finish time. Store them in a preallocated buffer, or fold them into a running min/max and histogram bins.

Never print from the timed path. Printing is slow, so it changes the very thing you're measuring. Have the housekeeping task report the statistics instead.

If you have a logic analyser, also toggle a GPIO at release and at finish. That gives you a measurement the firmware can't fool.`,
    },
    {
      title: 'Milestone 3: ISR to task',
      md: `Add the interrupt source, and hand its event off to a task with a queue or a direct task notification. Keep the ISR to the hand-off only.

Then measure the latency: how long is it from the interrupt firing to the task actually running?`,
      blocks: [
        {
          t: 'widget',
          name: 'rtos-scheduler',
          props: { scenario: 'isr-defer' },
          caption: 'A simulation of deferred interrupt handling, showing what it costs you in latency.',
        },
      ],
    },
    {
      title: 'Milestone 4: shared resources',
      md: `Introduce the shared resource (a log buffer, a bus, a display) and protect it.

Choose the primitive deliberately, because each one fits a different job. Use a mutex when a task needs to own a resource for a while. Use a queue to move data. Use a critical section only for a few instructions.

Then measure the longest time any task holds the lock.`,
      blocks: [
        {
          t: 'widget',
          name: 'race-condition',
          props: { scenario: 'counter' },
          caption: 'This is what the lock prevents. Interleave the steps by hand until an update is lost.',
        },
      ],
    },
    {
      title: 'Milestone 5: load it and measure',
      md: `Run the system for at least 30 minutes under the heaviest load you can create: buttons, maximum data rate, logging on.

Collect the jitter, response-time and deadline statistics, and the high-water mark of every stack. Then fill in the measured columns of the task table.`,
    },
    {
      title: 'Milestone 6: break it on purpose, then fix it',
      md: `Create a real timing fault, and document it with measurements taken before and after the fix.

Here's the one I'd suggest. Let a low-priority task hold a lock that the high-priority task needs, while a medium-priority task runs for a long time. Use a binary semaphore for the lock instead of a mutex.

Then fix it by design, not by luck. That means you can explain why the fix works, and your measurements show it.`,
      blocks: [
        {
          t: 'widget',
          name: 'rtos-scheduler',
          props: { scenario: 'priority-inversion' },
          caption: 'A simulation of the fault. Compare it with the `priority-inheritance` scenario.',
        },
      ],
    },
    {
      title: 'Milestone 7: size the stacks and write up',
      md: `Set the size of each stack from its measured high-water mark, plus a margin that you justify. Re-run the soak test with the new sizes, and report the final numbers against the requirements.`,
    },
  ],
  walkthrough: [
    `These are the decisions you need to justify in your write-up:

- **Priorities.** Did you assign them by deadline (shortest deadline gets the highest priority) or by "importance"? Show what the measurement says.
- **Queue lengths.** What happens when the consumer is slower than the producer? You can block, drop the oldest item or drop the newest. Each is right for some kind of data. Whichever you choose, count the drops.
- **Queue or notification for the ISR hand-off?** A notification is lighter, but it carries little data and has only one receiver.
- **Mutex or binary semaphore?** FreeRTOS mutexes implement priority inheritance, and binary semaphores don't. Which do you need for a lock, and which for signalling?
- **Timeouts on every blocking call.** A wait of \`portMAX_DELAY\` on a lock turns a bug somewhere else into a silent hang. What should each task do when a wait times out?`,
    {
      t: 'callout',
      kind: 'mistake',
      md: 'Two measurement mistakes to avoid: measuring with `printf` inside the timed loop, and reporting only the average. Take a task that is on time 999 times and 40 ms late once. Its average looks perfect. Report the maximum, and the count of activations that went over the deadline.',
    },
    {
      t: 'callout',
      kind: 'decision',
      md: "Use `vTaskDelayUntil` for the periodic task, and not `vTaskDelay`. A relative delay adds the task's own run time to every period, so the period drifts with load. The absolute form releases the task on a fixed grid.",
    },
  ],
  testing: [
    `Run each of these tests and record what you measure, with the numbers.

| Test | Procedure | You should see |
|---|---|---|
| Period accuracy | Log 10 000 releases of the periodic task | A mean period equal to the requirement, with the min and max inside the jitter you stated |
| Deadline adherence | Count the finishes that come later than the deadline over 30 minutes under load | A miss count at or below the rate you stated. Report the number even if it is zero |
| Interrupt latency | Take a timestamp in the ISR and another at task entry | A maximum below your requirement |
| Stack headroom | Read every task's high-water mark after the soak | A margin you can justify on every task, and no task close to zero |
| Overload | Produce data faster than it can be consumed | The overflow policy you documented, with the overflows counted, and high-priority timing unaffected |
| Induced inversion | Run milestone 6 before the fix | Deadline misses that show up in your own statistics |
| After the fix | Run the same test again | The misses are gone, and you have measured the lock-hold time |
| Independent check | Put a logic analyser on the toggled GPIO | Agreement with the firmware's own numbers |

Present the jitter as a histogram. A test with no numbers attached doesn't count as run.`,
  ],
  troubleshooting: [
    {
      symptom: 'The period is right on average, but the jitter is a whole tick',
      cause: 'Tick-based delays cannot release a task more finely than one tick period.',
      fix: 'Drive the task from a hardware timer or an `esp_timer` callback through a notification. Or state a requirement that the tick can meet.',
    },
    {
      symptom: 'Timing is fine until you enable logging',
      cause: 'The console output either blocks or takes a lock that the timed task also uses.',
      fix: 'Log from a low-priority task through a queue, and never print in the timed path.',
    },
    {
      symptom: 'The system freezes with no crash message',
      cause:
        'This is a deadlock. Either two tasks take two locks in opposite order, or a task is waiting with no timeout on something that never arrives.',
      fix: 'Settle on a single lock order and use it everywhere, add timeouts, and have the housekeeping task report which tasks have stopped checking in.',
    },
    {
      symptom: 'A task watchdog message that names the idle task',
      cause: 'A task at a higher priority never blocks, so the idle task never gets to run.',
      fix: 'Find the loop that polls without blocking, and make it wait on a queue, a notification or a delay.',
    },
    {
      symptom: 'Random crashes that move when you add a variable',
      cause: 'A stack is overflowing and corrupting whatever sits next to it in memory.',
      fix: 'Enable the stack-overflow check in the FreeRTOS configuration and read the high-water marks. The usual causes are large local arrays and deep `printf` calls.',
    },
  ],
  challenge: `Add a second hard-deadline task whose period is not a multiple of the first.

First show by calculation whether the task set should be schedulable. Then show by measurement whether it is. If the two disagree, find out why.`,
  quiz: [
    {
      q: `The FreeRTOS tick rate is 1 kHz. A periodic task uses \`vTaskDelay(pdMS_TO_TICKS(10))\` at the end of a loop whose body takes 2–3 ms. What period will you measure?`,
      kind: 'code',
      choices: [
        {
          t: `About 12–13 ms, because the delay only starts when the body has finished`,
          ok: true,
          why: `Correct. A relative delay starts counting when the body finishes, so the body's run time is added to every period.`,
        },
        {
          t: `Exactly 10 ms, because the delay is measured from the previous wake-up`,
          why: 'That describes an absolute delay (`vTaskDelayUntil`). The delay in this code is a relative one, and it has no way to make up for the work done before it.',
        },
        {
          t: `About 7–8 ms, because the kernel subtracts the time the body used`,
          why: `The body doesn't shorten the delay. Nothing subtracts the run time for you.`,
        },
      ],
    },
    {
      q: 'Mean response time is 1.1 ms against a 2 ms deadline. Is the requirement met?',
      kind: 'concept',
      choices: [
        {
          t: `Unknown: you need the maximum and the number of misses`,
          ok: true,
          why: `Correct. A mean hides the rare long responses, and those are exactly the failures a deadline exists to rule out.`,
        },
        {
          t: `Yes: 1.1 ms against 2 ms leaves almost 50% margin, which is ample`,
          why: `Margin on the mean tells you nothing about the tail of the distribution, and the tail is where a deadline gets missed.`,
        },
        {
          t: `No: for a hard deadline the mean must be below half the deadline`,
          why: `There's no such rule. What decides it is whether any single activation goes over the deadline.`,
        },
      ],
    },
    {
      q: 'High-priority task H waits for a lock held by low-priority L while medium-priority M runs for 50 ms. What is this, and what fixes it?',
      kind: 'arch',
      choices: [
        {
          t: `Priority inversion; use a mutex with priority inheritance, so L finishes its critical section first`,
          ok: true,
          why: `Correct. With inheritance, M can no longer pre-empt the task holding the lock, so H waits only as long as L's critical section.`,
        },
        {
          t: `Deadlock; add a timeout to H's wait so that it gives up, releases what it holds and retries later`,
          why: `Nothing here is waiting in a cycle. L will finish eventually. The trouble is that M is delaying it.`,
        },
        {
          t: `Starvation of L; lower H's priority so that L gets enough processor time to finish and unlock`,
          why: `Lowering H makes H's response worse, and it does nothing about M running ahead of the task that holds the lock.`,
        },
      ],
    },
    {
      q: "A task's stack high-water mark reads close to zero after a soak test. What does that tell you?",
      kind: 'concept',
      choices: [
        {
          t: `At some moment the task nearly exhausted its stack; a slightly deeper call path would overflow it`,
          ok: true,
          why: `Correct. The mark is the smallest amount of free space ever seen, so a value near zero means there was almost no margin.`,
        },
        {
          t: `The task has used almost none of its stack, so the allocation can safely be reduced`,
          why: `That reads the number backwards. The mark reports how much space was left free at the worst moment. It doesn't report how much was used.`,
        },
        {
          t: `The task has leaked heap memory, which the kernel reports through the same counter`,
          why: `The high-water mark is about the task's stack. Heap use is reported separately.`,
        },
      ],
    },
    {
      q: 'On a dual-core ESP32, why is "the other task has lower priority, so it cannot run while I do" not a valid critical section?',
      kind: 'arch',
      choices: [
        {
          t: 'The lower-priority task can run at the same time on the other core',
          ok: true,
          why: `Correct. With two cores, priority only orders the tasks that are competing for the same core, so you need real mutual exclusion.`,
        },
        {
          t: `The dual-core scheduler ignores priorities and shares time equally between ready tasks`,
          why: `The scheduler does honour priorities on a dual-core chip. Think about what priority can and can't order when there is more than one place to run.`,
        },
        {
          t: `An interrupt on the second core can raise the other task's priority above yours`,
          why: `Interrupts pre-empt tasks, but they don't change task priorities. The hazard on this chip comes from somewhere else.`,
        },
      ],
    },
  ],
  requirements: {
    functional: [
      'FR-1: your application has at least four tasks and one interrupt source, and you have documented the trigger, priority and blocking point of each.',
      'FR-2: at least one task has a stated period, deadline, jitter tolerance and acceptable miss rate.',
      'FR-3: the ISRs do the hand-off and nothing else, and all data that passes between tasks moves through queues or notifications.',
      'FR-4: every shared resource is protected, and every blocking call has a timeout with defined behaviour when it expires.',
      'FR-5: on request, the firmware reports its jitter statistics, deadline misses, queue overflow counts and every stack high-water mark.',
      'FR-6: under overload, low-priority work degrades in a way you have documented, and the hard-deadline task still meets its requirement.',
      'FR-7: the system runs for 30 minutes under load with no reset and no watchdog event.',
    ],
  },
  rubric: [
    {
      criterion: 'Timing requirements',
      points: 10,
      evidence: 'Your period, deadline, jitter and miss-rate figures, each with the reasoning behind it.',
    },
    {
      criterion: 'Architecture',
      points: 15,
      evidence: 'Your task diagram and task table, showing every queue, every lock and every ISR hand-off.',
    },
    {
      criterion: 'Instrumentation',
      points: 15,
      evidence:
        "The source for your measurement code, and the measured cost of one record call (or the argument that bounds it). If you have a logic analyser, also a figure from it that agrees with the firmware's own.",
    },
    {
      criterion: 'Measured results',
      points: 25,
      evidence:
        'The jitter histogram, min/max, miss count, interrupt latency and stack marks, all taken from a 30-minute run under load.',
    },
    {
      criterion: 'Induced fault and fix',
      points: 20,
      evidence:
        'Your measurements of the timing fault before and after the fix, and your explanation of the mechanism behind it.',
    },
    {
      criterion: 'Synchronisation correctness',
      points: 15,
      evidence:
        'A table of every shared resource, with the primitive that protects it and why you chose it. The file and line of each blocking call, with its timeout and what the task does when the timeout expires. On a dual-core chip, also the core each task runs on.',
    },
  ],
};

export default {
  skills: [],
  lessons: [],
  labs: [lab],
  glossary: [],
  troubleshooting: [],
  refs: [],
} satisfies SectionPart;
import type { Lab } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';
