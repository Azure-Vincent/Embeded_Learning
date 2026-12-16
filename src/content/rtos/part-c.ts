// Real-time systems, part C: mutexes and priority inversion, deadlock, real-time scheduling, inter-task design.
import type { Lesson } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const C = String.raw;

const figCeiling = `<svg viewBox="0 0 680 270" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="The three-task trace under an immediate priority ceiling of 3: Low runs its critical section at priority 3, High starts at tick 5 and finishes at tick 8">
<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4">
<rect x="188" y="50" width="102" height="26"/>
<rect x="222" y="110" width="170" height="26"/>
<rect x="290" y="170" width="306" height="26"/>
<rect x="250" y="244" width="24" height="14"/>
</g>
<rect x="290" y="50" width="102" height="26" fill="var(--sig1)"/>
<rect x="392" y="110" width="204" height="26" fill="var(--sig2)"/>
<rect x="120" y="170" width="170" height="26" fill="var(--sig3)"/>
<rect x="596" y="170" width="34" height="26" fill="var(--sig3)"/>
<rect x="120" y="244" width="24" height="14" fill="var(--sig1)"/>
<path d="M154 162V157H290V162M120 215H630" fill="none" stroke="currentColor" stroke-width="1.5"/>
<text x="110" y="68" text-anchor="end" fill="currentColor">High (3)</text>
<text x="110" y="128" text-anchor="end" fill="currentColor">Medium (2)</text>
<text x="110" y="188" text-anchor="end" fill="currentColor">Low (1)</text>
<text x="188" y="42" fill="var(--muted)">released at 2</text>
<text x="392" y="42" fill="currentColor">done at 8: response 6</text>
<text x="222" y="102" fill="var(--muted)">released at 3</text>
<text x="222" y="150" text-anchor="middle" fill="currentColor">lock held at ceiling 3</text>
<g font-size="13" text-anchor="middle" fill="currentColor">
<text x="120" y="234">0</text><text x="154" y="234">1</text><text x="188" y="234">2</text><text x="222" y="234">3</text><text x="256" y="234">4</text><text x="290" y="234">5</text><text x="324" y="234">6</text><text x="358" y="234">7</text><text x="392" y="234">8</text><text x="426" y="234">9</text><text x="460" y="234">10</text><text x="494" y="234">11</text><text x="528" y="234">12</text><text x="562" y="234">13</text><text x="596" y="234">14</text><text x="630" y="234">15</text>
</g>
<text x="104" y="234" text-anchor="end" fill="var(--muted)">tick</text>
<text x="152" y="256" fill="currentColor">running</text>
<text x="282" y="256" fill="currentColor">released, not running</text>
</svg>`;

const figLockOrder = `<svg viewBox="0 0 680 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Before: save takes settings then flash and restore takes flash then settings, forming a loop. After: both take settings then flash, so the arrows point one way">
<defs><marker id="rtosc-arrow-lo" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<path d="M340 14V240" stroke="var(--line)" stroke-width="1.5"/>
<g fill="var(--surface)" stroke="currentColor" stroke-width="1.5">
<rect x="30" y="100" width="120" height="44" rx="6"/>
<rect x="210" y="100" width="120" height="44" rx="6"/>
<rect x="370" y="100" width="120" height="44" rx="6"/>
<rect x="540" y="100" width="120" height="44" rx="6"/>
</g>
<g fill="none" stroke-width="2.5" marker-end="url(#rtosc-arrow-lo)">
<path stroke="var(--sig1)" d="M90 100C130 50 230 50 268 98"/>
<path stroke="var(--sig2)" d="M270 144C230 194 130 194 92 146"/>
<path stroke="var(--sig1)" d="M430 100C470 50 560 50 598 98"/>
<path stroke="var(--sig2)" d="M430 144C470 194 560 194 598 146"/>
</g>
<g text-anchor="middle" fill="currentColor">
<text x="90" y="127">settings</text><text x="270" y="127">flash</text>
<text x="430" y="127">settings</text><text x="600" y="127">flash</text>
<text x="180" y="24" font-weight="600">Before: opposite orders</text>
<text x="510" y="24" font-weight="600">After: settings, then flash</text>
<text x="180" y="50">save</text><text x="180" y="208">restore</text>
<text x="514" y="50">save</text><text x="514" y="208">restore</text>
</g>
<g text-anchor="middle" fill="var(--muted)">
<text x="180" y="238">the arrows make a loop</text>
<text x="510" y="238">every arrow points one way</text>
</g>
</svg>`;

const figRtaGantt = `<svg viewBox="0 0 700 275" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Schedule of tau1, tau2 and tau3 from t = 0 to 10 ms under rate-monotonic priorities; tau3 finishes exactly at its deadline of 10">
<defs><marker id="rtosc-arrow-rta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<g fill="var(--sig1)"><rect x="110" y="50" width="52" height="26"/><rect x="318" y="50" width="52" height="26"/><rect x="526" y="50" width="52" height="26"/></g>
<g fill="var(--sig2)"><rect x="162" y="110" width="104" height="26"/><rect x="422" y="110" width="104" height="26"/></g>
<g fill="var(--sig3)"><rect x="266" y="170" width="52" height="26"/><rect x="370" y="170" width="52" height="26"/><rect x="578" y="170" width="52" height="26"/></g>
<g fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#rtosc-arrow-rta)">
<path d="M110 30V47M318 30V47M526 30V47M110 90V107M422 90V107M110 150V167"/>
</g>
<path d="M110 215H630" fill="none" stroke="currentColor" stroke-width="1.5"/>
<path d="M630 36V215" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 4"/>
<text x="630" y="26" text-anchor="middle" fill="currentColor">τ3 deadline</text>
<text x="100" y="68" text-anchor="end" fill="currentColor">τ1, T = 4</text>
<text x="100" y="128" text-anchor="end" fill="currentColor">τ2, T = 6</text>
<text x="100" y="188" text-anchor="end" fill="currentColor">τ3, T = 10</text>
<g font-size="13" text-anchor="middle" fill="currentColor">
<text x="110" y="234">0</text><text x="162" y="234">1</text><text x="214" y="234">2</text><text x="266" y="234">3</text><text x="318" y="234">4</text><text x="370" y="234">5</text><text x="422" y="234">6</text><text x="474" y="234">7</text><text x="526" y="234">8</text><text x="578" y="234">9</text><text x="630" y="234">10</text>
</g>
<text x="96" y="234" text-anchor="end" fill="var(--muted)">ms</text>
<text x="370" y="262" text-anchor="middle" fill="var(--muted)">τ3 runs 3 to 4, 5 to 6 and 9 to 10, so R₃ = 10 ms</text>
</svg>`;

const figGpioTrace = `<svg viewBox="0 0 680 200" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="A GPIO trace with three pulses: the high time, the period from rising edge to rising edge, and a shaded band where the rising edge moves from period to period">
<defs><marker id="rtosc-arrow-g" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="450" y="56" width="24" height="88" fill="var(--warn-soft)"/>
<path d="M20 130H60V70H120V130H260V70H335V130H462V70H520V130H660" fill="none" stroke="var(--sig1)" stroke-width="2.5"/>
<g fill="none" stroke="currentColor" stroke-width="1.5" marker-start="url(#rtosc-arrow-g)" marker-end="url(#rtosc-arrow-g)">
<path d="M62 55H118"/><path d="M62 155H258"/><path d="M262 155H460"/>
</g>
<text x="60" y="40" fill="currentColor">high time = execution + preemption</text>
<text x="462" y="40" text-anchor="middle" fill="currentColor">jitter: spread of this edge</text>
<text x="160" y="176" text-anchor="middle" fill="currentColor">period</text>
<text x="361" y="176" text-anchor="middle" fill="currentColor">period</text>
</svg>`;

const figSupervisor = `<svg viewBox="0 0 680 265" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Two tasks check in; the supervisor feeds the watchdog at 1, 2 and 3 s; the process task stops checking in after 2.4 s, the feeds stop, and the watchdog resets the MCU at 5 s">
<defs><marker id="rtosc-arrow-wd" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<path d="M140 50H620M140 100H620M140 150H620M140 200H620" fill="none" stroke="var(--line)" stroke-width="1.5"/>
<path d="M540 30V215" fill="none" stroke="var(--bad)" stroke-width="2" stroke-dasharray="6 4"/>
<g fill="var(--sig1)"><circle cx="180" cy="50" r="6"/><circle cx="260" cy="50" r="6"/><circle cx="340" cy="50" r="6"/><circle cx="420" cy="50" r="6"/><circle cx="500" cy="50" r="6"/></g>
<g fill="var(--sig2)"><circle cx="196" cy="100" r="6"/><circle cx="268" cy="100" r="6"/><circle cx="332" cy="100" r="6"/></g>
<g fill="var(--ok)"><rect x="215" y="140" width="10" height="20"/><rect x="295" y="140" width="10" height="20"/><rect x="375" y="140" width="10" height="20"/></g>
<g fill="none" stroke="currentColor" stroke-width="1.5"><rect x="455" y="140" width="10" height="20"/><rect x="535" y="140" width="10" height="20"/></g>
<path d="M382 214H538" fill="none" stroke="currentColor" stroke-width="1.5" marker-start="url(#rtosc-arrow-wd)" marker-end="url(#rtosc-arrow-wd)"/>
<g text-anchor="end" fill="currentColor">
<text x="128" y="55">sample task</text><text x="128" y="105">process task</text><text x="128" y="155">supervisor</text><text x="128" y="205">watchdog</text>
</g>
<text x="346" y="90" fill="currentColor">stuck from here</text>
<text x="472" y="134" fill="currentColor">no feed</text>
<text x="530" y="192" text-anchor="end" fill="currentColor">reset, 2 s after the last feed</text>
<g font-size="13" text-anchor="middle" fill="currentColor">
<text x="140" y="248">0</text><text x="220" y="248">1</text><text x="300" y="248">2</text><text x="380" y="248">3</text><text x="460" y="248">4</text><text x="540" y="248">5</text><text x="620" y="248">6</text>
</g>
<text x="128" y="248" text-anchor="end" fill="var(--muted)">time (s)</text>
</svg>`;

const lessons: Lesson[] = [
  // ───────────────────────────────────────────────────────────────── 9
  {
    id: 'rtos-mutex-inversion',
    title: 'Mutexes and priority inversion',
    minutes: 55,
    summary: `What a mutex gives you (ownership, hold time, recursion), how a low-priority task can stall a high-priority one indefinitely, and how priority inheritance bounds that. We also cover where inheritance stops helping, and the Mars Pathfinder resets.`,
    skills: ['rtos-sk-mutex', 'rtos-sk-inversion'],
    blocks: [
      `## What a mutex protects and what it can cost

When two tasks share a bus, a driver or a data structure, you need a way to make sure only one of them is using it at any moment. For very short work a critical section does that. For anything that takes longer, the standard tool is a **mutex**: a lock that lets one task at a time use the shared resource.

A mutex has a timing cost that you can't see in the code. A high-priority task that needs the lock can be delayed by tasks that never touch it. That effect is called **priority inversion**. In this lesson we'll look at the mutex itself, then at the inversion, then at the protocols that put a bound on it.

We'll use one running example: three tasks that share nothing except one I2C bus. The **high**-priority task reads an IMU every 5 ms. The **low**-priority task reads a slow temperature sensor once a second. A **medium**-priority task compresses log data and never touches the bus.

The bus is protected with a lock, and yet every few minutes the IMU task misses its deadline by 80 ms. The cause turns out to be the medium task, even though it takes no lock at all. By the end of the lesson you'll be able to explain how.`,

      `## What a mutex is

A [[Mutex]] (short for mutual exclusion lock) lets one task at a time into a region of code that uses a shared resource. You've already met the binary semaphore, which looks similar. A mutex differs from it in three ways that matter:

- **Ownership.** The kernel records which task holds the mutex, and only that task should give it back. This is why you can't use a mutex from an ISR: an ISR isn't a task, so it can't be an owner.
- **Priority inheritance.** If a higher-priority task blocks on a mutex, the kernel temporarily raises the holder's priority to match. We'll get to why that matters below.
- **Created available.** \`xSemaphoreCreateMutex()\` returns a mutex that can be taken straight away. A binary semaphore starts empty.`,
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          'Here is a bus transaction protected by a mutex, with a timeout. `i2c_read_imu_registers()` and `convert_units()` are functions you would write yourself. The FreeRTOS calls and error codes were checked against the ESP-IDF v6.1 headers.',
        code: C`static SemaphoreHandle_t s_i2c_mutex;       /* s_i2c_mutex = xSemaphoreCreateMutex(); */

esp_err_t imu_read(imu_sample_t *out)
{
    if (xSemaphoreTake(s_i2c_mutex, pdMS_TO_TICKS(20)) != pdTRUE) {
        return ESP_ERR_TIMEOUT;             /* bus busy for too long: report it */
    }
    esp_err_t err = i2c_read_imu_registers(out);   /* the only code that runs locked */
    xSemaphoreGive(s_i2c_mutex);

    if (err == ESP_OK) {
        convert_units(out);                 /* private data: no lock needed */
    }
    return err;
}`,
        explain: [
          {
            lines: '5',
            md: `If the mutex is free, the kernel marks this task as the holder and returns immediately. If it's taken, the task moves to the Blocked state on the mutex's wait list, and the kernel compares its priority with the holder's (that comparison is what drives inheritance, covered below).`,
          },
          {
            lines: '5-7',
            md: `The timeout is finite on purpose. If the bus gets stuck or the tasks deadlock, you get an error you can log and recover from, where an infinite wait would give you a silent hang.`,
          },
          {
            lines: '8-9',
            md: 'Every path between the take and the give has to reach the give. Notice there is no early `return` between them.',
          },
          {
            lines: '11-13',
            md: `The work on private data happens after the give. The **hold time** is how long the mutex is held, and it's what every other user of the bus may have to wait.`,
          },
        ],
      },
      `### Hold time is the number you design

The longest time any task holds a mutex is the longest any other task can be made to wait for it once. So hold time is the design parameter, and you want it small.

Do the minimum under the lock: copy the data out, release, then process. Never log, delay, or wait for user input while holding a mutex.

### Recursive mutexes

What happens if a task that already holds a mutex tries to take it again? With an ordinary mutex, the task blocks on itself forever.

A **recursive mutex** (\`xSemaphoreCreateRecursiveMutex\`, \`xSemaphoreTakeRecursive\`/\`GiveRecursive\`) allows it. The task that already holds one may take it again, and the mutex is released once it has been given the same number of times.

Recursive mutexes are sometimes a legitimate convenience when a locked public function calls another locked public function. But if you find you need one, that's often a sign that the locking boundaries are unclear. A cleaner structure is public functions that lock and then call private \`_unlocked\` helpers.`,
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Using a mutex as a signal, or a semaphore as a lock',
        md: `If you take a mutex in one task and give it in another (or in an ISR), you break ownership. The inheritance bookkeeping ends up attached to the wrong task, and builds with \`configASSERT\` stop in the kernel.

The opposite mistake is guarding a resource with a **binary semaphore**. It works functionally, but it has **no priority inheritance**, which brings back the problem described below.

The rule: signal with semaphores or notifications, and lock with mutexes.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'This version of the bus read returns early when the read fails. What happens the first time `i2c_read_imu_registers()` returns an error?',
            kind: 'code',
            lang: 'c',
            code: C`if (xSemaphoreTake(s_i2c_mutex, pdMS_TO_TICKS(20)) != pdTRUE) {
    return ESP_ERR_TIMEOUT;
}
esp_err_t err = i2c_read_imu_registers(out);
if (err != ESP_OK) {
    return err;
}
xSemaphoreGive(s_i2c_mutex);`,
            choices: [
              {
                t: 'The mutex is never given, so every later take of it times out.',
                ok: true,
                why: `The early return skips the give, so the kernel still records this task as the holder. Every later take, by any task including this one, waits its full timeout and fails.`,
              },
              {
                t: 'The kernel gives the mutex back when the function returns.',
                why: `The kernel tracks which task holds a mutex, not which function took it. Returning from a function releases nothing.`,
              },
              {
                t: 'Only the IMU task is affected, because it is the owner.',
                why: `Ownership decides who may give the mutex. While it stays taken, every task that shares the bus has to wait on it.`,
              },
              {
                t: 'Nothing, because the 20 ms timeout releases the lock.',
                why: `The timeout limits how long a taker waits for the mutex. It never takes the mutex away from a task that holds it.`,
              },
            ],
          },
        ],
      },

      `## How priority inversion happens

Take three tasks on one core: H (high), M (medium) and L (low). H and L share a lock. M shares nothing. Follow what happens step by step:

1. L takes the lock.
2. H becomes ready, preempts L, and tries to take the lock. It blocks, and L resumes. So far this is **bounded** inversion: H waits for L's critical section, which you kept short.
3. M becomes ready. M has a higher priority than L, so it preempts L. M doesn't need the lock, so nothing stops it.
4. L can't run, so it can't release the lock, so H can't run. **H is now waiting for M**, a lower-priority task that it has no relationship with.

This is **unbounded [[Priority inversion]]**. H's delay is no longer limited by any critical section. It's limited by how long M (and any other medium-priority task) chooses to run. In the I2C example at the start of this lesson, the 80 ms is the log compressor.

### A trace you can check tick by tick

The trace below uses the same numbers as the simulator that follows it, so you can check every tick.

- Low (priority 1) starts at tick 0, works for 1 tick, then holds the lock for 4 ticks of work.
- High (priority 3) is released at tick 2, works for 1 tick, then needs the lock for 2 ticks.
- Medium (priority 2) is released at tick 3 and computes for 6 ticks without touching the lock.

The lock is a binary semaphore, so there's no inheritance.`,
      {
        t: 'ascii',
        caption:
          'Unbounded priority inversion with a lock that has no inheritance. Reading the symbols: █ = running, ▒ = Blocked on the lock, r = Ready but not chosen, . = not released yet or already finished.',
        text: `tick:    0  1  2  3  4  5  6  7  8  9 10 11 12 13 14
High:    .  .  █  ▒  ▒  ▒  ▒  ▒  ▒  ▒  ▒  ▒  █  █  .
Medium:  .  .  .  █  █  █  █  █  █  .  .  .  .  .  .
Low:     █  █  r  r  r  r  r  r  r  █  █  █  r  r  █
lock:    -  L  L  L  L  L  L  L  L  L  L  L  H  H  -

tick 0   Low runs its first tick, then takes the lock (free).
tick 1   Low is inside its critical section: 1 of 4 ticks done.
tick 2   High is released and preempts Low (3 > 1). Low still holds the lock.
tick 3   High asks for the lock and Blocks. Medium is released at the same instant.
         Ready tasks: Medium (2) and Low (1). Medium wins.
ticks 3-8  Medium computes. Low cannot run, so it cannot give the lock, so High cannot run.
ticks 9-11 Medium is done. Low finishes the remaining 3 ticks of its critical section and gives.
tick 12  High gets the lock 9 ticks after asking: 3 ticks of Low's critical section
         plus all 6 ticks of Medium. It finishes at tick 14, response time 12.`,
      },
      {
        t: 'widget',
        name: 'rtos-scheduler',
        props: { scenario: 'priority-inversion' },
        title: 'Watch the inversion',
        caption:
          "The starting values are the ones in the trace above. Try lengthening Medium's run time: High's response time grows tick for tick with it, even though the two share nothing. Then solve the task without touching a priority.",
      },
      {
        t: 'predict',
        q: 'Same three tasks and the same times, but the lock is now a FreeRTOS mutex with priority inheritance. Low holds it; at tick 3 High blocks on it and Medium becomes ready. Which task runs in tick 3?',
        choices: [
          {
            t: "Low, running at High's priority, so Medium cannot preempt it.",
            ok: true,
            why: "When H blocked, the kernel raised L to H's priority. That puts M below L, so M stays Ready until L gives the mutex and drops back down.",
          },
          {
            t: "Medium, because priority 2 is higher than Low's priority 1.",
            why: "That compares M with L's base priority. While L holds a mutex that H is waiting for, L's effective priority is H's.",
          },
          {
            t: 'High, because the kernel hands it the mutex as soon as it asks.',
            why: "The kernel can't take the resource away from L in the middle of a transaction. All it can do is make L finish as quickly as possible.",
          },
        ],
        reveal:
          "With inheritance, H waits for at most what's left of L's critical section. M only runs after H has finished. So the inversion is bounded by the hold time again.",
      },
      {
        t: 'ascii',
        caption:
          "Here is the same task set with a mutex in place of the binary semaphore. The bottom row shows Low's effective priority.",
        text: `tick:    0  1  2  3  4  5  6  7  8  9 10 11 12 13 14
High:    .  .  █  ▒  ▒  ▒  █  █  .  .  .  .  .  .  .
Medium:  .  .  .  r  r  r  r  r  █  █  █  █  █  █  .
Low:     █  █  r  █  █  █  r  r  r  r  r  r  r  r  █
Low pri: 1  1  1  3  3  3  1  1  1  1  1  1  1  1  1

tick 3   High Blocks on the mutex. The kernel raises Low, the holder, from 1 to 3.
         Ready tasks: Low (now 3) and Medium (2). Low wins.
ticks 3-5  Low finishes the remaining 3 ticks of its critical section at priority 3.
tick 6   Low gives the mutex and drops back to 1. High takes it and runs.
tick 8   High is done: response time 6 instead of 12. Only now does Medium start.
         High waited 3 ticks: what was left of Low's critical section, and nothing else.`,
      },
      {
        t: 'widget',
        name: 'rtos-scheduler',
        props: { scenario: 'priority-inheritance' },
        title: 'The same scenario with inheritance',
        caption:
          "Watch Low's priority column change at tick 3 and again at tick 6. The task set here asks for more: High must finish by tick 7, and with a 4-tick critical section it finishes at tick 8. Inheritance can't help any further, so find what can.",
      },
      {
        t: 'check',
        questions: [
          {
            q: "Go back to the first trace (binary semaphore, no inheritance) and change one number: Medium now computes for 10 ticks instead of 6. What is High's response time?",
            kind: 'concept',
            choices: [
              {
                t: '16 ticks',
                ok: true,
                why: `High still asks for the lock at tick 3, and now waits for 10 ticks of Medium plus the 3 ticks left of Low's critical section. It gets the lock at tick 16 and finishes at tick 18, which is 16 ticks after its release at tick 2.`,
              },
              {
                t: '12 ticks',
                why: `That is the response time with Medium's original 6 ticks. Without inheritance every extra tick of Medium is an extra tick for High, because Low can't run to give the lock.`,
              },
              {
                t: '6 ticks',
                why: `That is the response time with inheritance, where Medium can't preempt the holder. With a binary semaphore nothing raises Low, so Medium runs first.`,
              },
              {
                t: '17 ticks',
                why: `That counts all 4 ticks of Low's critical section after tick 3. Low had already done 1 of them at tick 1, before High arrived, so only 3 are left.`,
              },
            ],
          },
          {
            q: "Now make the same change in the second trace, where the lock is a mutex with inheritance. What is High's response time with Medium computing for 10 ticks?",
            kind: 'concept',
            choices: [
              {
                t: '6 ticks',
                ok: true,
                why: `Low runs at priority 3 while High waits, so Medium can't start until High has finished. Medium's run time has dropped out of High's response time altogether.`,
              },
              {
                t: '10 ticks',
                why: `That assumes Medium's extra 4 ticks still land in High's wait. With inheritance they can't, because the boosted holder outranks Medium.`,
              },
              {
                t: '16 ticks',
                why: `That is the answer without inheritance. Here the holder is raised when High blocks, which changes who runs at tick 3.`,
              },
              {
                t: '8 ticks',
                why: `8 is the tick at which High finishes, not its response time. Response time is measured from its release at tick 2.`,
              },
            ],
          },
        ],
      },

      `## Where priority inheritance stops helping

Inheritance fixed the trace above, but it has limits you need to know before you rely on it.

- **It bounds the wait without removing it.** H still waits for the rest of L's critical section. A task's worst-case blocking is (roughly) the longest critical section of any lower-priority task on each mutex it uses.
- **Only mutexes inherit.** Binary semaphores, queues and critical sections don't.
- **FreeRTOS's implementation is simplified.** When a task holds several mutexes, its inherited priority is only dropped once it has released all of them, so it can run boosted for longer than it should. The kernel source calls this a deliberate simplification. The mechanism is exact only for a task that holds one mutex at a time.
- **It does nothing if the holder is blocked** on something else (a delay, another mutex). Raising the priority of a sleeping task doesn't wake it. Never block while holding a mutex.
- **On two cores** a medium task may run on the other core instead, so inversion may not appear in the same form. It still exists whenever all the contenders are tied to one core or the system is busy.

### The alternative: a priority ceiling

There's another family of protocols, called **[[Priority ceiling]]**. Each mutex gets a *ceiling*: the highest priority of any task that ever uses it.

In the simple variant (immediate ceiling, also called highest-locker), a task is raised to the ceiling the moment it **takes** the mutex. Inheritance, by contrast, only raises it when someone later blocks on the mutex.

Compare the two on the trace above. With inheritance, High started, ran into the lock and waited. With a ceiling of 3, Low would have run its whole critical section at priority 3 from tick 1, and High wouldn't have started until the lock was free.

On one core, and provided no task blocks while holding a lock, the ceiling protocol guarantees more than inheritance does:

- A task can be blocked **at most once** per activation, for one critical section of a lower-priority task, even if it uses several locks.
- Tasks that use only ceiling locks can't deadlock with each other.

Inheritance gives neither guarantee. A task that takes two mutexes can be blocked once for each, and deadlock is still possible.

A ceiling has a price too. It delays tasks whose priority lies between the holder's and the ceiling even when nobody wants the lock, and you have to know every user of every lock in advance.

FreeRTOS provides inheritance only. The harder case at the end of this lesson looks at a hand-made ceiling. The last lesson of this section removes the lock altogether by giving the resource to one owner task.`,
      {
        t: 'figure',
        caption:
          'The same three tasks under an immediate priority ceiling of 3, worked out by hand from the rules above. Low runs its whole critical section at priority 3, so High waits before it starts instead of after it asks, and still finishes at tick 8.',
        svg: figCeiling,
      },
      {
        t: 'worked',
        title: 'Blocking budget for a task that uses two mutexes',
        problem: `A high-priority task H needs 3 ms of CPU per activation and must finish within 9 ms of its release. It takes mutex A once and mutex B once, never both at the same time. Two lower-priority tasks share them: L1 holds A for at most 2 ms, and L2 holds B for at most 5 ms. A medium-priority task uses neither mutex. No task runs above H, and no task blocks while holding a mutex. Does H meet its deadline with priority inheritance, and what can you change on FreeRTOS if it doesn't?`,
        steps: [
          {
            ask: 'With inheritance, how many times can H be blocked in one activation?',
            md: `Once for each mutex it uses. Suppose L2 took B and was then preempted by L1, which took A. H is released, blocks on A for L1's 2 ms, and later blocks on B for L2's 5 ms. Inheritance stops the medium task from stretching either wait, but both waits can still happen in the same activation. The worst-case blocking is B = 2 + 5 = **7 ms**.`,
          },
          {
            ask: 'What is the response time, and does it meet 9 ms?',
            md: `Nothing runs above H, so there is no interference term: R = C + B = 3 + 7 = **10 ms**. That misses the 9 ms deadline by 1 ms.`,
          },
          {
            ask: 'What would an immediate priority ceiling give?',
            md: `With ceilings H can be blocked at most once per activation, for one critical section, so the worst case is the longer one, 5 ms. R = 3 + 5 = **8 ms**, which meets the deadline. FreeRTOS provides inheritance only, so this shows you the size of the gap rather than a switch you can turn on.`,
          },
          {
            ask: 'Which change can you make with inheritance alone?',
            md: `Shorten the longest hold time. If L2 copies its data out under the lock and processes it after the give, as the IMU code at the start of this lesson does, and that brings its hold time down to 3 ms, then B = 2 + 3 = **5 ms** and R = 3 + 5 = **8 ms**, within 9 ms.`,
          },
          {
            md: `Before you trust the 8 ms, measure L2's new hold time on the target under worst-case load, for example by setting a spare GPIO high while the lock is held. The analysis is only as good as the hold times you put into it.`,
          },
        ],
        takeaway: `With inheritance, add one worst-case critical section for each mutex the task uses; with a ceiling, count only the longest. When the sum is too large on FreeRTOS, the number you control is the hold time.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Three ways out of the I2C problem',
        md: `1. **A mutex with inheritance and a short hold time.** This is the simple option. H's worst-case wait is one full transaction by L.
2. **One "bus owner" task.** Only that task touches I2C, and the others send it requests through a queue. There's no lock and no inversion. The latency becomes queueing delay, which you can prioritise.
3. **Give the slow sensor its own bus.** Hardware removes the sharing entirely.

Option 1 is right when transactions are short. Option 2 scales better, and it puts timeouts and error recovery in one place. The one choice that's never right is a binary semaphore as the lock.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A mutex has an immediate ceiling of 5. A priority-1 task takes it. While it holds it, a priority-3 task that never uses this mutex becomes ready. What happens?',
            kind: 'concept',
            choices: [
              {
                t: 'The priority-3 task waits until the lock is given.',
                ok: true,
                why: `The holder already runs at 5, above 3, so the priority-3 task stays Ready until the holder gives the mutex and drops back to 1. This is the price of a ceiling: it delays tasks that never wanted the lock.`,
              },
              {
                t: 'It preempts the holder, as it would under inheritance.',
                why: `Under inheritance it would, since nobody higher is waiting. A ceiling raises the holder the moment it takes the lock, whether anyone is waiting or not.`,
              },
              {
                t: 'It runs, and the kernel raises it to 5 as well.',
                why: `A ceiling applies only to tasks that take that mutex. A task that never takes it keeps its own priority.`,
              },
              {
                t: 'It deadlocks with the holder.',
                why: `There is no cycle here: the priority-3 task holds nothing and waits for no lock. It is only waiting for the CPU.`,
              },
            ],
          },
        ],
      },

      `## Mars Pathfinder, briefly

This bug has a well-known real case. In July 1997, shortly after landing, the Mars Pathfinder lander began resetting itself, losing or delaying data each time.

The standard reference is the account written afterwards by Glenn Reeves, who led the flight software team at JPL (it circulates under the title "What really happened on Mars?"). What follows keeps to that account.

The lander ran VxWorks. A high-priority bus-management task and a low-priority meteorological data task both used a shared resource (the "information bus"). It was protected by a mutex that had been created **without** priority inheritance.

You can now predict the rest. Occasionally the low task held the mutex when the bus task needed it, and a medium-priority communications task then ran for a long time, preempting the low one. A scheduling check that ran every cycle noticed that the bus task hadn't completed, treated that as a serious fault and reset the system.

The engineers reproduced the fault on a replica of the spacecraft computer on Earth, with the operating system's event tracing switched on. They fixed the lander by uploading a small change that turned priority inheritance **on** for that mutex.

These are the lessons usually drawn from it:

- Inversion is a real bug, and it depends on rare timing.
- The reset logic did its job by turning a stalled task into a recoverable restart.
- Leaving tracing and patching facilities in the flight software made remote diagnosis and repair possible.

Details beyond these (exact task names, how often it happened) vary between retellings. Go to Reeves's account if you need them.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: fixing a lock in a running product',
        md: `The Pathfinder fix was a small change, and it was still reproduced on a replica before it was uploaded. Do the same on your own scale.

Reproduce the missed deadline on a development unit first, with a GPIO or a trace on the high-priority task, so that you know what "fixed" looks like. Then change one thing (the lock type, or one hold time) and measure the worst response again under the same load.

Before you update any device in the field, keep the known-good image and a tested way to reflash it, and roll the change out to a few units before the rest. Treat priority changes with the same care: raising one task to cure an inversion can make another task, which was meeting its deadline, start missing it.`,
      },

      {
        t: 'exercise',
        prompt:
          "Worst-case blocking. H (priority 3) needs 2 ms of CPU per activation and takes mutex B once. L (priority 1) holds mutex B for at most 4 ms. M (priority 2), which does not use B, runs for up to 30 ms at a time. No task is higher than H. With priority inheritance, what is H's worst-case response time in ms (from becoming ready to finishing)?",
        hints: [
          'Start with M. With inheritance, can it run while H is waiting for the mutex?',
          "H's response time is its own execution time plus the worst-case blocking by a lower-priority task that holds the mutex.",
        ],
        answer: { type: 'number', value: 6, tol: 0.1, unit: 'ms' },
        solution:
          "With inheritance, L runs at H's priority while H waits, so M can't get in. That leaves L as the only thing H waits for, and L holds the mutex for at most 4 ms. Add H's own 2 ms of work: **2 + 4 = 6 ms**.\n\nCompare that with no inheritance (for example a binary semaphore used as the lock). One burst of M adds 30 ms, which makes 36 ms. And since M can become ready again and again, there's no real bound at all.",
      },

      {
        t: 'exercise',
        prompt:
          'Find the three defects in this bus-sharing code. `bus_lock` guards an SPI bus shared by a priority-8 display task and a priority-2 SD-card logger; a priority-5 audio task also exists.',
        code: C`static SemaphoreHandle_t bus_lock;

void bus_init(void)
{
    bus_lock = xSemaphoreCreateBinary();
    xSemaphoreGive(bus_lock);
}

void logger_write_block(const uint8_t *data, size_t len)   /* priority 2 */
{
    xSemaphoreTake(bus_lock, portMAX_DELAY);
    sd_write(data, len);
    ESP_LOGI("sd", "wrote %u bytes", (unsigned)len);
    vTaskDelay(pdMS_TO_TICKS(5));          /* let the card settle */
    xSemaphoreGive(bus_lock);
}`,
        hints: [
          'Look at how the lock is created. What kind of object is it, and what does that kind lack?',
          'List everything that happens while the lock is held. Which of those things need the bus?',
          'Suppose `sd_write` hangs. What happens to the display task?',
        ],
        solution:
          "1. **A binary semaphore is used as a lock.** It has no priority inheritance. So when the display task (8) waits for the bus, the audio task (5) can preempt the logger (2) and stall the display indefinitely. Use `xSemaphoreCreateMutex()`.\n2. **The hold time includes logging and a 5 ms delay.** While the logger sleeps it still holds the bus, and inheritance can't speed up a blocked task. Give the mutex right after `sd_write`. If the card truly needs the bus idle for 5 ms, that's a property of the SD driver: handle it deliberately there and budget it as hold time, so it isn't hidden.\n3. **`portMAX_DELAY` everywhere.** A hung card blocks the display forever and gives you no diagnostic. Use a finite timeout and handle the failure.",
      },

      `## A harder case: raising your own priority instead of locking`,
      {
        t: 'exercise',
        prompt:
          'A team replaces a mutex with "raise my own priority to the maximum, do the work, restore it" (using `vTaskPrioritySet`) to avoid inversion. On a single core, what does this achieve, what does it cost compared with a mutex, and when is it actually reasonable? What changes on a dual-core ESP32?',
        hints: [
          'While the task is at maximum priority, which tasks can preempt it?',
          'Which tasks get delayed: only the ones that want the resource, or all of them?',
          'On two cores, does being the highest-priority task stop a task that is running on the other core?',
        ],
        solution:
          "On one core this is a hand-made **priority ceiling at the maximum level**. Nothing can preempt the task during the work, so no other task can touch the resource and no inversion occurs.\n\nThe cost is that **every** task is delayed for the duration, including urgent ones that never use the resource. In effect it's like suspending the scheduler. A real ceiling would raise the task only to the highest priority among the resource's users. So the trick is reasonable when the protected work is short and all the urgent tasks use the resource anyway.\n\nOn a dual-core ESP32 it provides **no exclusion at all**: a task on the other core runs at the same time regardless of priority. There you need a mutex, or a spinlock-based critical section for very short work.",
      },

      {
        t: 'refs',
        items: [
          {
            title:
              'Mastering the FreeRTOS Real Time Kernel — resource management chapter (mutexes, priority inversion, inheritance)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel-Book',
          },
          {
            title: 'FreeRTOS-Kernel: include/semphr.h (mutex and recursive mutex API contracts)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel/blob/main/include/semphr.h',
          },
          {
            title:
              'Sha, Rajkumar, Lehoczky: "Priority Inheritance Protocols: An Approach to Real-Time Synchronization", IEEE Transactions on Computers, 1990',
            url: 'https://ieeexplore.ieee.org/document/57058',
            note: 'The original analysis of inheritance and ceiling protocols. URL not load-tested here; search by title.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: "In the classic three-task inversion, which task's execution makes the high-priority task's delay *unbounded*?",
        kind: 'concept',
        choices: [
          {
            t: 'The medium-priority task that does not use the lock at all.',
            ok: true,
            why: "It preempts the low-priority holder, so the holder can't release the lock. And how long it runs has nothing to do with any critical section, so nothing limits the delay.",
          },
          {
            t: 'The low-priority task, because its critical section can be of any length.',
            why: "Its critical section is whatever length you wrote, and that's the bounded part of the wait. If it were allowed to run, it would release the lock promptly.",
          },
          {
            t: 'The high-priority task itself, by blocking.',
            why: 'Blocking on a held lock is correct behaviour. The fault lies in what is allowed to run while it waits.',
          },
        ],
      },
      {
        q: 'What does priority inheritance do when a priority-9 task blocks on a mutex held by a priority-2 task?',
        kind: 'concept',
        choices: [
          {
            t: 'Temporarily runs the holder at priority 9 until it gives the mutex.',
            ok: true,
            why: "While it's boosted, tasks at priorities 3 to 8 can't preempt the holder, so it finishes its critical section as soon as possible.",
          },
          {
            t: 'Takes the mutex from the holder and transfers it to the priority-9 task at once.',
            why: 'The holder may be halfway through using the resource. Taking the mutex away at that point would corrupt whatever it protects.',
          },
          {
            t: 'Lowers the waiting task to priority 2.',
            why: "Lowering the waiter would make things worse, because even more tasks could then run ahead of it. The kernel doesn't touch the waiter's priority.",
          },
        ],
      },
      {
        q: 'Why can a mutex not be given from an ISR to "release" a resource when a transfer completes?',
        kind: 'arch',
        choices: [
          {
            t: 'A mutex has an owner task, and an ISR is not a task.',
            ok: true,
            why: 'Ownership and the priority-inheritance state are attached to the task that took the mutex. The correct pattern is for the ISR to signal that the transfer is complete, and for the owning task to give the mutex.',
          },
          {
            t: 'An ISR cannot call any kernel function, mutex or otherwise.',
            why: 'ISRs can call the FromISR family of functions. The restriction here comes from what a mutex means.',
          },
          {
            t: 'Giving a mutex takes too long for interrupt context.',
            why: "Speed isn't the issue. The operation is wrong in meaning, and the kernel doesn't support it.",
          },
        ],
      },
      {
        q: 'A task holding a mutex calls `vTaskDelay(pdMS_TO_TICKS(100))`. A higher-priority task then blocks on the mutex. What does inheritance achieve?',
        kind: 'code',
        choices: [
          {
            t: 'Nothing useful: the holder is asleep, and a raised priority does not shorten a delay.',
            ok: true,
            why: 'The waiter stays blocked for the rest of the 100 ms. Inheritance only helps a holder that is Ready and being preempted.',
          },
          {
            t: 'The kernel cancels the rest of the delay so that the holder can finish and give.',
            why: 'The kernel never cuts a delay short because of a mutex. The holder asked to sleep, so it sleeps.',
          },
          {
            t: 'The higher-priority task skips the mutex.',
            why: 'Exclusion is never bypassed. The waiter stays blocked until the mutex is given or its own timeout runs out.',
          },
        ],
      },
      {
        q: 'On Mars Pathfinder, what was the fix uploaded to the spacecraft?',
        kind: 'concept',
        choices: [
          {
            t: 'Enabling priority inheritance on the mutex shared by the high- and low-priority tasks.',
            ok: true,
            why: 'With inheritance on, the medium-priority task could no longer preempt the low-priority holder while the high-priority task was waiting.',
          },
          {
            t: 'Disabling the check that kept resetting the system when the bus task ran late.',
            why: 'That check was the safety net that recovered the system each time. Without it, the bus task would have stayed stalled with nothing to notice.',
          },
          {
            t: 'Permanently raising the low-priority task above the medium-priority communications task.',
            why: 'A permanent change would distort the whole schedule. The real fix only changes priorities while the mutex is contended.',
          },
        ],
      },
      {
        q: 'What is the practical meaning of a mutex\'s "hold time" for schedulability?',
        kind: 'concept',
        choices: [
          {
            t: 'It is blocking that a higher-priority user of the mutex can suffer on each activation.',
            ok: true,
            why: 'Under inheritance, a task can be blocked for the longest critical section of a lower-priority task on a mutex it uses. You have to add that blocking to its worst-case response time.',
          },
          {
            t: 'It is the time the kernel needs to create the mutex and add it to its lists.',
            why: 'Creation happens once at start-up, so it plays no part in run-time response.',
          },
          {
            t: "It lengthens the holder's own response time and nobody else's.",
            why: "The holder is the one task that hold time doesn't delay. It matters to everyone else who wants the resource.",
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 10
  {
    id: 'rtos-deadlock',
    title: 'Deadlocks',
    minutes: 40,
    summary: `A deadlock needs four conditions to hold at the same time. We look at each one, then at how you break one of them by design: lock ordering, timeouts with back-off, and not nesting locks at all.`,
    skills: ['rtos-sk-deadlock'],
    blocks: [
      `## Why deadlocks need to be designed out

In the last lesson a task waited too long for a lock. This lesson is about tasks that wait forever. A **deadlock** happens when tasks wait for each other in a cycle, so that none of them can ever continue.

It can arise in any design where a task holds one lock while waiting for another, or blocks on a queue that only another blocked task can service. Two things make it hard to catch. It depends on timing, so each code path can pass its tests on its own. And it doesn't announce itself: the affected tasks stop while the rest of the system keeps running.

Here's an example. A handheld device has two buttons. "Save" copies settings from RAM to flash: it locks the settings, then locks the flash. "Restore" copies them back: it locks the flash, then locks the settings.

Each button works on its own. Pressing both at once freezes the device about one time in twenty. There's no crash and no watchdog message from the idle task, and the heartbeat LED keeps blinking, but the two tasks never run again.`,

      `## What a deadlock is

A [[Deadlock]] is a set of tasks where each one is waiting for something that only another task in the set can provide. None of them can proceed, so none ever releases what the others need.

It helps to compare it with two failures that look similar. In starvation, some task is running and hogging the CPU. In a deadlock, nobody in the set is running. And in a crash everything stops, whereas here the rest of the system carries on.`,
      {
        t: 'ascii',
        caption:
          'The two-lock deadlock from the save/restore example. Each task holds one mutex and waits for the other one.',
        text: `save_task                         restore_task
  take(settings)  ✔                 take(flash)     ✔
  ── preempted ──────────────────►
                                    take(settings)  ✖ blocks (held by save)
  ◄──────────────────────────────
  take(flash)     ✖ blocks (held by restore)

        save ──waits for──► flash ──held by──► restore
          ▲                                       │
          └──held by── settings ◄──waits for──────┘`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A device freezes as in the save/restore example: the save and restore tasks never run again. A trace of CPU use shows the idle task getting about 95 % of the CPU. Which failure does that fit?',
            kind: 'concept',
            choices: [
              {
                t: 'A deadlock between the two frozen tasks.',
                ok: true,
                why: `In a deadlock nobody in the set runs, so the CPU time they would have used goes to whatever is left, here mostly the idle task. The rest of the system carrying on fits the same picture.`,
              },
              {
                t: 'Starvation by a busy higher-priority task.',
                why: `A task hogging the CPU would show up as that task taking most of the CPU time. A mostly idle CPU means nothing is keeping the frozen tasks off the processor.`,
              },
              {
                t: 'A crash of the whole firmware.',
                why: `A crash stops everything, including the idle task and the heartbeat. Here the scheduler is still running normally.`,
              },
            ],
          },
        ],
      },

      `## The four Coffman conditions

So what does it take for a deadlock to be possible? There are four conditions, known as the Coffman conditions, and a deadlock is possible only if **all four** hold at once:

1. **Mutual exclusion**: a resource can be held by one task at a time.
2. **Hold and wait**: a task holds one resource while waiting for another.
3. **No preemption**: a resource can't be taken away from its holder.
4. **Circular wait**: there is a cycle, where T1 waits for T2, which waits for … which waits for T1.

That gives you a way to design deadlock out. Break any one of the four and deadlock is impossible.

Which one should you break? In firmware, conditions 1 and 3 are usually built into what a mutex is. So you go after **2** or **4**.`,
      {
        t: 'predict',
        q: 'Task A runs `take(X); take(Y); …; give(Y); give(X);`. Task B runs `take(Y); take(X); …; give(X); give(Y);`. A has higher priority than B, single core. When does this pair deadlock?',
        choices: [
          {
            t: 'Only if A becomes ready while B holds Y and has not yet taken X.',
            ok: true,
            why: 'A cycle forms when each task holds the lock the other needs. B takes Y, A preempts and takes X, A blocks on Y, then B resumes and blocks on X. For that to happen, A has to become ready while B is between its two takes.',
          },
          {
            t: 'Every time both run, because they take the locks in opposite orders.',
            why: 'If either task completes both of its takes before the other starts, no cycle forms. Whether it deadlocks depends on how the two interleave, which is why the fault is intermittent.',
          },
          {
            t: 'Never, because the higher-priority task always gets the lock it asks for.',
            why: 'Priority decides who runs. It has no say in who holds a lock, so a high-priority task still blocks on a mutex held by a lower one.',
          },
        ],
        reveal:
          'The window is "B holds Y but has not yet taken X". If A becomes ready inside that window, the cycle closes. One in twenty is plausible for two button presses. For other code one in ten million is plausible, and it is equally fatal when it happens.',
      },
      {
        t: 'ascii',
        caption:
          "This is the simulator's starting schedule, tick by tick. A (priority 2) takes M1 then M2, and B (priority 1) takes M2 then M1. Each works for 2 ticks between its two takes. B starts at tick 0 and A is released at tick 1.",
        text: `tick:   0  1  2  3  4  5  6 ...
runs:   B  A  A  B  -  -  -        - = only the idle task runs
M1:     -  A  A  A  A  A  A        (holder)
M2:     B  B  B  B  B  B  B

tick 0   B takes M2 (free) and does the first of its 2 ticks of work.
tick 1   A is released and preempts B (2 > 1). A takes M1 (free) and works.
tick 2   A works. B is Ready, holding M2, with 1 tick of work left before its second take.
tick 3   A asks for M2: held by B, so A Blocks. (Inheritance raises B to priority 2. It changes nothing.)
         B runs its last tick of work.
tick 4   B asks for M1: held by A, which is Blocked waiting for B. The cycle is closed.
         A waits for M2 -> held by B -> waits for M1 -> held by A. Nothing can ever run to break it.

The window: B holds M2 from tick 0 and takes M1 at the end of its 2 ticks of work.
A deadlocks only if it gets M1 inside that window. Release A at tick 0 (A runs first and takes
both) or at tick 2 or later (B already holds both, A just waits) and both tasks finish.`,
      },
      {
        t: 'widget',
        name: 'rtos-scheduler',
        props: { scenario: 'deadlock' },
        title: 'Step into the deadlock',
        caption:
          'With the starting values it deadlocks at tick 4. Move A\'s release time and watch it get "fixed" by timing alone, then put it back. After that, make both tasks take the locks in the same order and try every release time again.',
      },
      {
        t: 'check',
        questions: [
          {
            q: 'In the simulator trace, inheritance raises B to priority 2 at tick 3, when A blocks on M2. Why does that not break the deadlock?',
            kind: 'concept',
            choices: [
              {
                t: 'B still needs M1, which A holds, so B blocks too.',
                ok: true,
                why: `Inheritance makes B run sooner, and B does run its last tick of work. A raised priority doesn't let B take a lock someone else holds, so at tick 4 it blocks on M1 and the cycle closes.`,
              },
              {
                t: 'Inheritance only works when there are three tasks.',
                why: `Inheritance acts whenever a higher-priority task blocks on a mutex, with any number of tasks. It did act here, but a raised priority can't release a lock.`,
              },
              {
                t: 'The kernel turns inheritance off once two mutexes are held.',
                why: `Nothing turns it off. The simplification in FreeRTOS concerns when a boost is dropped, not whether it happens.`,
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Why a bench test rarely finds the deadlock',
        problem: `Use the save/restore pair with an idealised timing model. The save task runs once a second (every 1000 ms). After it takes the settings mutex, 0.2 ms pass before it takes the flash mutex. A deadlock happens only if restore takes the flash mutex inside that 0.2 ms window. Assume the button presses that start restore land at random moments, unrelated to the save task's schedule. You test on the bench with 200 presses. In the field, 1000 devices each see 20 presses a day.`,
        steps: [
          {
            ask: 'What fraction of the time is the window open?',
            md: `0.2 ms out of every 1000 ms: 0.2 / 1000 = **0.0002**, or 1 press in 5000 on average.`,
          },
          {
            ask: 'How likely is the bench test to show the deadlock at least once?',
            md: `Each press misses the window with probability 1 − 0.0002 = 0.9998. All 200 miss with probability 0.9998^200 ≈ 0.961, so the chance of seeing at least one freeze is about **3.9 %**. Even 5000 presses give only about **63 %**.`,
          },
          {
            ask: 'How often does the field see it?',
            md: `1000 × 20 = 20 000 presses a day, and 20 000 × 0.0002 = about **4 frozen devices a day**.`,
          },
          {
            md: `The numbers come from a simplified model, and real timing is rarely this random. The conclusion survives the simplification: a window this small passes almost any test you can afford, then shows up across a fleet. That is why you remove one of the four conditions by design (a fixed lock order, or no nesting) instead of testing until the freeze stops appearing.`,
          },
        ],
        takeaway: `Chance per event = window ÷ period, and the field rate is that chance × events per day. If the expected field rate is above zero, design the cycle out; the bench will rarely show it to you.`,
      },

      `## Preventing deadlock by design

You have three tools. The first two each break one of the Coffman conditions. The third doesn't prevent anything, but it lets you recover.

### Lock ordering (breaks circular wait)

Give every mutex in the system a rank, and require that a task holding a lock may only take locks of *higher* rank.

Why does that work? A cycle would need someone to take a lower-ranked lock while holding a higher one, and the rule forbids exactly that.

Write the order down in one header comment. This is the most effective single rule, and you can check it in code review.

### Don't nest (breaks hold and wait)

If no task ever holds two locks, no cycle can exist. There are a few ways to get there:

- Copy what you need out from under the first lock, release it, then take the second.
- Put both resources behind one lock.
- Give each resource an owner task and send it messages. A task blocked on its own queue holds nothing.

### Timeouts with back-off (recovery, not prevention)

Take the second lock with a finite timeout. If it fails, **release the first lock**, wait a short time (preferably randomised) and retry.

Releasing is the essential step. A timeout that leaves the first lock held turns a deadlock into repeated failure and fixes nothing.

The randomisation matters too. Without it, two tasks can retry in step forever. That's called a *livelock*: both tasks are busy and neither makes progress.`,
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          'Here is the save/restore pair made safe by a global lock order: settings before flash, always. The semaphore calls were checked against the ESP-IDF v6.1 headers. The flash and report functions are ones you would write yourself.',
        code: C`/* LOCK ORDER (lowest rank first): s_settings_mutex, then s_flash_mutex. */
static SemaphoreHandle_t s_settings_mutex;
static SemaphoreHandle_t s_flash_mutex;

static bool lock_both(TickType_t timeout)
{
    if (xSemaphoreTake(s_settings_mutex, timeout) != pdTRUE) {
        return false;
    }
    if (xSemaphoreTake(s_flash_mutex, timeout) != pdTRUE) {
        xSemaphoreGive(s_settings_mutex);      /* never keep one while failing on the other */
        return false;
    }
    return true;
}

static void unlock_both(void)
{
    xSemaphoreGive(s_flash_mutex);             /* release in reverse order */
    xSemaphoreGive(s_settings_mutex);
}

void save_settings(void)
{
    if (!lock_both(pdMS_TO_TICKS(200))) { report_busy(); return; }
    flash_write_settings();
    unlock_both();
}

void restore_settings(void)
{
    if (!lock_both(pdMS_TO_TICKS(200))) { report_busy(); return; }
    flash_read_settings();
    unlock_both();
}`,
        explain: [
          {
            lines: '1',
            md: `The lock order is a property of the whole program, so it's documented once, where the locks are declared.`,
          },
          {
            lines: '5-15',
            md: `Both operations acquire the locks through one helper. That leaves exactly one place where the order is encoded, so nobody can get it backwards.`,
          },
          {
            lines: '10-13',
            md: 'If the second take fails, the helper gives the first lock back and returns holding nothing. The caller is never left in a "half-locked" state.',
          },
        ],
      },
      {
        t: 'figure',
        caption:
          'Each arrow is one task taking its first lock and then its second. Opposite orders make a loop, which is what a circular wait needs. With one fixed order every arrow points the same way, and no loop can form.',
        svg: figLockOrder,
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: deadlock fixes around flash writes',
        md: `The locks in this example guard a flash write, and a write that stops halfway can leave the stored settings part old and part new. So when you add timeouts, put them where giving up is harmless.

In \`lock_both\`, both takes happen before \`flash_write_settings()\` starts, so a timeout means nothing was written. Never add a timeout path that abandons the write once it has begun.

Test the fix on a development unit, pressing both buttons together many times with the new order in place, and keep a known-good image at hand in case a change leaves the board unable to read its settings at start-up.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Hidden nesting',
        md: `Most real deadlocks don't look like two visible \`take\` calls. They come from a call made while holding a lock, into a module that takes its own lock.

Two common cases: logging while holding the settings mutex (the logger locks the UART), and invoking a callback with a lock held (the callback calls back into you).

The rule: **do not call out of your module while holding your module's lock.** The same applies to blocking on a queue while you hold a mutex that the task which would service the queue needs.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Which defence should you use?',
        md: `Use **no nesting** wherever you can, because it needs no global knowledge. Where two locks really must be held together, use a **documented global order** and acquire them through a helper.

Then add **finite timeouts** everywhere as detection. A logged timeout tells you which lock and which task. A task-level watchdog (covered in the last lesson) turns an undetected deadlock into a controlled restart.

Do not rely on timeouts alone as the design.`,
      },
      {
        t: 'worked',
        title: 'Finding a lock order for three hidden nestings',
        problem: `A code review lists every place where a task holds one mutex while taking another, including the ones hidden inside called functions:

- The storage task holds \`flash_mutex\` and calls \`cfg_get()\`, which takes \`cfg_mutex\`.
- The settings task holds \`cfg_mutex\` and calls \`log_write()\`, which takes \`uart_mutex\`.
- The log task holds \`uart_mutex\` and copies old log lines to flash, which takes \`flash_mutex\`.

Find out whether a deadlock is possible, and choose a lock order the code can follow.`,
        steps: [
          {
            ask: 'Write each nesting as an arrow from the lock held to the lock taken. Do the arrows form a loop?',
            md: `The arrows are flash → cfg, cfg → uart and uart → flash. Following them brings you back to flash, so there is a cycle through all three tasks. No two tasks take the same pair in opposite orders, which is why a pair-by-pair check would miss it.`,
          },
          {
            ask: 'Can you rank the three locks so that every arrow goes upward?',
            md: `No. A loop can't climb all the way round, so any ranking leaves at least one arrow going downward. At least one nesting has to change.`,
          },
          {
            ask: 'Which arrow is cheapest to remove?',
            md: `The logging one. The settings task can copy the message it wants to log, give \`cfg_mutex\`, and only then call \`log_write()\`. That is the "don't call out of your module while holding your lock" rule from the callout above, and it removes cfg → uart.`,
          },
          {
            ask: 'What order do the two remaining arrows allow?',
            md: `The remaining arrows are uart → flash and flash → cfg. Rank them uart = 1, flash = 2, cfg = 3, and both nestings now take a higher rank while holding a lower one. Write that order in one comment where the mutexes are declared.`,
          },
        ],
        takeaway: `Draw every nesting as an arrow, hidden ones included. A loop means a deadlock is possible: remove one arrow by un-nesting, then read the lock order off the arrows that remain.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Suppose someone deletes the line `xSemaphoreGive(s_settings_mutex);` inside the second `if` of `lock_both`. A restore then times out on the flash mutex once. What happens next?',
            kind: 'code',
            choices: [
              {
                t: 'Every later save and restore fails with `report_busy()`.',
                ok: true,
                why: `The failed call returns still holding the settings mutex, and nothing ever gives it. Every later \`lock_both\` call, from either task, now times out on its first take.`,
              },
              {
                t: 'Nothing: the next restore takes both locks normally.',
                why: `The settings mutex was never given back, so the next take of it, even by the same task, waits for a give that never comes.`,
              },
              {
                t: 'The two tasks deadlock in the original cycle.',
                why: `Both tasks still take the locks in the same order, so no cycle can form. The failure here is a lock that is never released, which is a different bug.`,
              },
              {
                t: 'The kernel gives the mutex back when the timeout expires.',
                why: `A timeout ends a wait. It never releases a lock that the task already holds.`,
              },
            ],
          },
        ],
      },

      {
        t: 'exercise',
        prompt:
          'Where does this deadlock? Give the exact interleaving, name which Coffman condition you will break, and show the change.',
        code: C`static SemaphoreHandle_t lcd_mutex, i2c_mutex;

void ui_task_draw_temp(void)             /* UI task, priority 4 */
{
    xSemaphoreTake(lcd_mutex, portMAX_DELAY);
    int t = sensor_read_temp();          /* takes and gives i2c_mutex inside */
    lcd_printf("T=%d", t);
    xSemaphoreGive(lcd_mutex);
}

void sensor_task_poll(void)              /* sensor task, priority 6 */
{
    xSemaphoreTake(i2c_mutex, portMAX_DELAY);
    int t = i2c_read_temp_raw();
    if (t > LIMIT) {
        lcd_show_warning();              /* takes and gives lcd_mutex inside */
    }
    xSemaphoreGive(i2c_mutex);
}`,
        hints: [
          'For each function, write down the order in which the two mutexes are acquired. Include the ones taken inside the called functions.',
          'Look for a point where the UI task holds one mutex and the sensor task holds the other.',
          'Could either function do its second operation after it has released its first lock?',
        ],
        solution:
          'Start with the orders. The UI task takes `lcd` then `i2c`. The sensor task takes `i2c` then `lcd`. They are opposite, so a cycle is possible.\n\nHere is the interleaving. The UI task takes `lcd_mutex`. The sensor task (higher priority) preempts it, takes `i2c_mutex`, reads a value over the limit, and blocks on `lcd_mutex`. The UI task resumes, calls `sensor_read_temp()`, and blocks on `i2c_mutex`. That closes the cycle.\n\nNotice it only happens when the temperature is over the limit at that moment. So the fault appears precisely when the warning matters.\n\nBreak **hold and wait**, because neither function needs both locks at once:\n```c\nvoid ui_task_draw_temp(void)\n{\n    int t = sensor_read_temp();          /* i2c lock taken and released inside */\n    xSemaphoreTake(lcd_mutex, portMAX_DELAY);\n    lcd_printf("T=%d", t);\n    xSemaphoreGive(lcd_mutex);\n}\n\nvoid sensor_task_poll(void)\n{\n    xSemaphoreTake(i2c_mutex, portMAX_DELAY);\n    int t = i2c_read_temp_raw();\n    xSemaphoreGive(i2c_mutex);\n    if (t > LIMIT) lcd_show_warning();   /* lcd lock taken with nothing else held */\n}\n```\nNow no task holds two locks, so no cycle can form. (You should still replace `portMAX_DELAY` with finite timeouts.)',
      },

      {
        t: 'exercise',
        prompt:
          'A system has 4 mutexes, ranked 1–4. A code review finds these acquisition sequences in different tasks: (a) 1→3, (b) 2→4, (c) 3→4, (d) 4→2, (e) 1→2→3. Which sequence violates the ordering rule (answer with its letter), and which other sequence could it deadlock with?',
        hints: [
          'Recall the rule: while you hold rank r, you may only take ranks greater than r.',
          'Once you have the violator, look for a sequence that takes the same two locks in the opposite order.',
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*\\(?d\\)?', '\\bd\\b'],
          nudge: 'Look for a sequence that goes from a higher rank to a lower one.',
        },
        solution:
          "**(d)** takes 2 while holding 4. It can deadlock with **(b)**, which takes 4 while holding 2: (b) holds 2 and wants 4, while (d) holds 4 and wants 2. All the others only go upward, so they can't form a cycle among themselves.\n\nThere is a second, less obvious cycle through (d), and it involves three tasks. (e) holds 1 and 2 and wants 3. (c) holds 3 and wants 4. (d) holds 4 and wants 2. No two of them take the same pair in opposite orders, which is why comparing sequences pair by pair isn't a sufficient review.\n\nChecking each sequence against the rank rule is sufficient. One violation is enough to make a cycle possible, and with no violations a cycle is impossible.",
      },

      `## A harder case: a deadlock with no mutexes`,
      {
        t: 'exercise',
        prompt:
          'Two tasks communicate with two queues of length 4: A sends requests to B on Q1 and B sends replies to A on Q2, both with `portMAX_DELAY`. There are no mutexes anywhere. Under a burst, the two tasks freeze. Explain how this is a deadlock in terms of the four conditions, and give two fixes.',
        hints: [
          'There are no locks here, so what is the "resource" each task is waiting for?',
          'What is A doing when Q1 is full? And what is B doing when Q2 is full?',
        ],
        solution:
          "The resources are **free slots** in the queues. A is blocked sending on a full Q1, waiting for B to receive. B is blocked sending a reply on a full Q2, waiting for A to receive. Each is waiting for the other to do something it can't do while it is blocked.\n\nNow check the four conditions:\n\n- Mutual exclusion: a slot holds one item.\n- Hold and wait: each task holds its pending work while it waits.\n- No preemption: queued items are not discarded.\n- Circular wait: A→B→A.\n\nTwo fixes:\n\n1. **A never blocks on send without also servicing replies.** For example, A limits its outstanding requests to Q2's capacity (a counting semaphore used as \"credits\"), so B's reply always has room.\n2. **Finite send timeouts with a defined overflow policy** (drop, coalesce or report), so one side always goes back to receiving.\n\nThe general point is that cyclic blocking message paths need flow control designed in, in the same way that cyclic lock graphs need an order.",
      },

      {
        t: 'refs',
        items: [
          {
            title: 'Coffman, Elphick, Shoshani: "System Deadlocks", ACM Computing Surveys, 1971',
            url: 'https://dl.acm.org/doi/10.1145/356586.356588',
            note: 'The source of the four necessary conditions. URL not load-tested here; search by title.',
          },
          {
            title:
              'Mastering the FreeRTOS Real Time Kernel — resource management chapter (deadlock, recursive mutexes, gatekeeper tasks)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel-Book',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Which change makes the save/restore deadlock impossible rather than merely less likely?',
        kind: 'arch',
        choices: [
          {
            t: 'Both operations take the two mutexes in the same fixed order.',
            ok: true,
            why: "With one global order, a cycle of waits can't form, whatever the timing.",
          },
          {
            t: 'Raising the priority of the save task.',
            why: 'Priority changes who runs first. A high-priority task still blocks on a lock held by a lower one, so the cycle can still close.',
          },
          {
            t: 'Debouncing the buttons so that two presses are always at least 50 ms apart.',
            why: 'That narrows the window for one usage pattern. Any other way of triggering both operations close together still deadlocks.',
          },
        ],
      },
      {
        q: 'A task takes mutex A, then tries mutex B with a 100 ms timeout. On timeout it logs an error and retries taking B, still holding A. What has been achieved?',
        kind: 'code',
        choices: [
          {
            t: 'Nothing: the deadlock persists because A is never released; it is now a logged deadlock.',
            ok: true,
            why: 'Recovery by timeout only works if the task backs off completely. It has to release what it holds so that the other task can finish.',
          },
          {
            t: 'The deadlock is resolved by the first timeout, because the wait for B was abandoned.',
            why: 'The other task is still waiting for A. Nothing about the cycle changed when the timeout expired.',
          },
          {
            t: 'The kernel breaks the deadlock by releasing B from the other task.',
            why: 'FreeRTOS never takes a mutex back from a task. Only the holder can give it.',
          },
        ],
      },
      {
        q: 'Which is an example of *hidden* lock nesting?',
        kind: 'code',
        choices: [
          {
            t: "Calling a logging function, which locks the UART, while holding your own module's mutex.",
            ok: true,
            why: 'Two locks are held at once, but only one `take` is visible in your code. The order is decided by whoever wrote the other module.',
          },
          {
            t: 'Taking the same mutex in two different functions that never call each other, in two tasks.',
            why: 'If each function gives the mutex before it returns, only one lock is ever held at a time, so nothing is nested.',
          },
          {
            t: 'Using two mutexes in two unrelated tasks, one each.',
            why: 'Nesting means some task holds one lock while it waits for another. Here no task ever holds two.',
          },
        ],
      },
      {
        q: 'The heartbeat LED still blinks but two tasks have stopped responding and CPU load is low. Which is most consistent with a deadlock rather than starvation?',
        kind: 'concept',
        choices: [
          {
            t: 'Both stuck tasks are in the Blocked state, each on a mutex the other holds.',
            ok: true,
            why: "Deadlocked tasks aren't runnable and use no CPU. A task list that shows them Blocked on each other's locks is the signature.",
          },
          {
            t: 'One of the two is in the Running state continuously and the other is Ready behind it.',
            why: "That's the picture of starvation or a busy loop: something is consuming the CPU, and the others are Ready but never chosen.",
          },
          {
            t: 'The idle task never runs.',
            why: 'In a deadlock the stuck tasks consume nothing, so the idle task gets more time, and the low CPU load in the question says the same.',
          },
        ],
      },
      {
        q: 'Why does "one owner task per resource, others send it messages" eliminate lock-order deadlocks?',
        kind: 'arch',
        choices: [
          {
            t: 'No task ever holds a resource while waiting for another, so hold-and-wait cannot occur.',
            ok: true,
            why: 'A requester holds nothing while it waits for a reply, and the owner works through the requests one at a time.',
          },
          {
            t: 'A queue hand-off is faster than a mutex, so the window for a deadlock closes.',
            why: "Speed isn't the reason, and a queue hand-off usually costs more than an uncontended mutex.",
          },
          {
            t: 'Owner tasks run at the highest priority, so nothing can interleave with them.',
            why: 'The owner can be at any priority, and other tasks can interleave with it freely. Priority plays no part in why the pattern is safe.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 11
  {
    id: 'rtos-realtime',
    title: 'Timing constraints and real-time scheduling',
    minutes: 60,
    summary: `What deadlines, latency and jitter mean, and how to describe tasks with the periodic task model. From there: rate-monotonic priorities and the Liu-Layland bound, response-time analysis, measuring with a GPIO and a logic analyser, and sizing stacks.`,
    skills: ['rtos-sk-rma', 'rtos-sk-measure', 'rtos-sk-periodic'],
    blocks: [
      `## What a real-time claim requires

A **real-time system** is one where a result that arrives after its deadline counts as a failure. Control loops, protocol timing and safety functions are all of this kind.

How do you know the deadlines are met? Testing alone can't establish it, because a test only covers the runs you observed. For example, a drone's attitude loop that meets its 2 ms deadline 99.99 % of the time fails once every 20 seconds of flight.

So a claim that a system is real-time needs two things. It needs an **argument** that the deadline is met in the worst case, and a **measurement** that checks the argument's assumptions. This lesson covers both.`,

      `## The vocabulary you need first

A common belief is that "real-time" means fast. It doesn't. It means **correctness depends on when** the result arrives, as well as on what the result is.

How bad a late result is depends on the system, and there are three classes:

| Class | A missed deadline means | Example |
|---|---|---|
| **Hard** | system failure | airbag firing, motor commutation, a bus protocol's response window |
| **Firm** | the result is worthless but nothing breaks; occasional misses tolerated | a video frame, a sensor sample that gets skipped |
| **Soft** | value degrades with lateness | UI response, logging |

Next, three measures that people often confuse:

- **[[Latency]]** is the delay from an event to the response to it.
- **[[Jitter]]** is the *variation* in that delay (or in a period) from one occurrence to the next. A control loop often tolerates a constant 300 µs latency better than a latency that wanders between 50 and 300 µs.
- **Throughput** is the work completed per second. Optimising for throughput (batching, long critical sections, big buffers) often makes latency and jitter worse.

Finally, two times that sound alike. **[[WCET]]** (worst-case execution time) is the longest a piece of code can take to run *uninterrupted* on the target. **Response time** is how long it takes from release to completion, including any time the task spends preempted or blocked.

Deadlines are about response time. WCET is one of the inputs you need to compute it.`,
      {
        t: 'check',
        questions: [
          {
            q: 'A task has a WCET of 2 ms and a deadline of 4 ms. In its worst case, higher-priority tasks preempt it for a total of 3 ms during one activation. Does it meet its deadline?',
            kind: 'concept',
            choices: [
              {
                t: 'No: its response time is 5 ms.',
                ok: true,
                why: `Response time counts the preemption as well as the task's own execution: 2 + 3 = 5 ms, which is past the 4 ms deadline.`,
              },
              {
                t: 'Yes: its WCET of 2 ms is under 4 ms.',
                why: `WCET is how long the code takes uninterrupted. The deadline applies to the response time, which also includes the 3 ms during which other tasks ran.`,
              },
              {
                t: 'Yes: 3 ms of preemption is under the deadline too.',
                why: `The two delays add up, because the task can't run its own 2 ms of work while it is preempted.`,
              },
              {
                t: 'It depends on the throughput of the CPU.',
                why: `Throughput is work per second and says nothing about the timing of one activation. The numbers given are already enough to decide.`,
              },
            ],
          },
        ],
      },

      `## The periodic task model

To reason about deadlines we need a compact description of each task. The usual one describes task *i* by three numbers:

- **T** is the period (or, for event-driven tasks, the minimum time between activations).
- **C** is the worst-case execution time per activation.
- **D** is the relative deadline. Often D = T, meaning "finish before the next activation".

From these you get the task's **utilisation**, U = C/T. That's the fraction of one CPU the task needs. Total utilisation is the sum over all tasks.

If the total exceeds 1 (per core), the tasks need more CPU time than exists, and no scheduler can help.`,

      `## Rate-monotonic priorities and the Liu-Layland bound

Now the question you actually face in a design: which task gets which priority?

**Rate-monotonic (RM) assignment** gives a rule: the shorter the period, the higher the priority. Liu and Layland proved in 1973 that for independent periodic tasks with D = T on one processor, RM is the *optimal* fixed-priority assignment. That means if any fixed assignment meets all deadlines, RM does too.

They also gave a sufficient test. *n* tasks under RM always meet their deadlines if

**U = Σ Cᵢ/Tᵢ ≤ n(2^(1/n) − 1)**

| n | 1 | 2 | 3 | 4 | 5 | → ∞ |
|---|---|---|---|---|---|---|
| bound | 1.000 | 0.828 | 0.780 | 0.757 | 0.743 | ln 2 ≈ 0.693 |

### Worked check: three tasks against the bound

Take three tasks: sampling (C = 2 ms, T = 10 ms), control (C = 5 ms, T = 25 ms) and telemetry (C = 10 ms, T = 50 ms).

First add up the utilisation. Each task works out to 0.2, so U = 0.2 + 0.2 + 0.2 = 0.60.

Then find the bound for n = 3: 3 × (2^(1/3) − 1) = 3 × 0.2599 = 0.780.

Since 0.60 ≤ 0.780, all deadlines are guaranteed under RM priorities (sampling highest, telemetry lowest).

### What the test can and can't tell you

The test is **sufficient, not necessary**. That gives three regions:

- Below the bound, the deadlines are guaranteed.
- Above 1, meeting them is impossible.
- In between, the result is *unknown*.

Many task sets in that middle region, up to U = 1, are schedulable. They always are when the periods are harmonic, meaning each period is a multiple of the next shorter one. To find out for a particular set, you need the exact test that comes next.`,
      {
        t: 'check',
        questions: [
          {
            q: 'Three tasks under RM priorities: (C = 1 ms, T = 4 ms), (C = 2 ms, T = 8 ms) and (C = 3 ms, T = 12 ms). What does the Liu-Layland test tell you?',
            kind: 'concept',
            choices: [
              {
                t: 'All deadlines are guaranteed.',
                ok: true,
                why: `U = 0.25 + 0.25 + 0.25 = 0.75, which is below the three-task bound of 0.780, so the sufficient test passes.`,
              },
              {
                t: 'The result is unknown, so you need response-time analysis.',
                why: `That is the case only between the bound and 1. Add the three utilisations and compare the sum with 0.780 again.`,
              },
              {
                t: 'A deadline will be missed, since 0.75 is close to the limit.',
                why: `Being close to the bound changes nothing. Only being above it makes the test inconclusive, and only being above 1 makes a miss certain.`,
              },
            ],
          },
          {
            q: 'Three tasks with periods of 5, 10 and 20 ms have a total utilisation of 0.9. What can you say under RM priorities?',
            kind: 'concept',
            choices: [
              {
                t: 'All met: the periods are harmonic.',
                ok: true,
                why: `Each period is a multiple of the next shorter one (10 = 2 × 5 and 20 = 2 × 10). With harmonic periods, RM meets every deadline up to U = 1.`,
              },
              {
                t: 'Unknown: 0.9 is above the 0.780 bound.',
                why: `Above the bound the general test is inconclusive, but this set has a property that settles the question. Look at how the periods relate to each other.`,
              },
              {
                t: 'A miss is certain, since 0.9 > 0.780.',
                why: `The bound is sufficient, not necessary, so exceeding it doesn't prove a miss. Only a utilisation above 1 does that.`,
              },
            ],
          },
        ],
      },

      `## Response-time analysis

The exact test computes each task's worst-case response time directly. Here's the intuition. A task's response time is made of three parts:

- its own execution,
- any blocking by lower-priority tasks that hold a lock it needs,
- the execution of every higher-priority activation that arrives while it's trying to finish.

As a formula:

**Rᵢ = Cᵢ + Bᵢ + Σ over higher-priority j of ⌈Rᵢ / Tⱼ⌉ × Cⱼ**

Notice that R appears on both sides, so you can't solve it in one step. You iterate. Start with R = Cᵢ + Bᵢ, plug that into the right-hand side, and repeat. Stop when the value stops changing (the task meets its deadline if R ≤ Dᵢ) or when it exceeds the deadline (the task fails).

### Worked example: a set that fails the simple test

Use RM priorities and no blocking, with τ1 (C = 1, T = 4), τ2 (C = 2, T = 6) and τ3 (C = 3, T = 10).

The utilisation is U = 0.25 + 0.333 + 0.30 = 0.883. That's above the 0.780 bound, so the simple test is inconclusive and we need the iteration. Take the tasks from highest priority down:

- R₁ = 1. Nothing is above τ1, so its response time is its own execution. ✔ (≤ 4)
- R₂: start 2 → 2 + ⌈2/4⌉×1 = 3 → 2 + ⌈3/4⌉×1 = 3. The value repeats, so R₂ = 3. ✔ (≤ 6)
- R₃: start 3 → 3 + ⌈3/4⌉×1 + ⌈3/6⌉×2 = 6 → 3 + 2×1 + 1×2 = 7 → 3 + 2 + 2×2 = 9 → 3 + 3 + 4 = 10 → 3 + ⌈10/4⌉×1 + ⌈10/6⌉×2 = 3 + 3 + 4 = 10. The value repeats, so R₃ = 10. ✔ (≤ 10, with nothing to spare)

So the set is schedulable even though it fails the utilisation bound. It also has zero margin: add 1 ms of blocking from a mutex and τ3 misses.

### Other policies you'll see named

- **Deadline-monotonic** assigns priority by shortest deadline. It's the optimal fixed assignment when D < T.
- **EDF** (earliest deadline first) uses dynamic priorities. It can use up to 100 % of one CPU, but it behaves less predictably in overload, and it isn't what FreeRTOS provides.`,
      {
        t: 'figure',
        caption:
          'The worked example on one timeline, with all three tasks released together at t = 0 (arrows mark releases). τ3 only gets the gaps the two higher-priority tasks leave, and its last unit of work ends exactly at its deadline.',
        svg: figRtaGantt,
      },
      {
        t: 'callout',
        kind: 'warn',
        title: 'What the model leaves out',
        md: `The analysis assumes independent tasks, a known C, one core, and switching that costs nothing. Real systems add:

- ISR time (treat each ISR as a highest-priority "task"),
- critical-section and mutex blocking (the B term),
- context-switch overhead,
- tick granularity,
- caches.

On ESP32, the Wi-Fi and Bluetooth stacks also run their own high-priority tasks and interrupts that you did not write.

Treat the analysis as the design argument and the measurement as its check. Neither replaces the other.`,
      },
      {
        t: 'worked',
        title: 'Checking a new interrupt against a zero-slack task set',
        problem: `Take the worked example set again, in milliseconds: τ1 (C = 1, T = 4), τ2 (C = 2, T = 6) and τ3 (C = 3, T = 10), with RM priorities and deadlines equal to periods. A new feature adds an interrupt whose handler takes at most 0.2 ms and which fires at most once every 5 ms. Before you flash the new firmware, find out whether every task still meets its deadline.`,
        steps: [
          {
            ask: 'How do you put the interrupt into the analysis?',
            md: `As the callout above says, treat it as a task above all the others, with C = 0.2 ms and T = 5 ms (its minimum time between activations). It now interferes with all three tasks.`,
          },
          {
            ask: 'Do τ1 and τ2 still pass?',
            md: `R₁: start at 1, then 1 + ⌈1/5⌉×0.2 = 1.2, then 1 + ⌈1.2/5⌉×0.2 = 1.2. So R₁ = **1.2 ms**, within 4.

R₂: start at 2, then 2 + ⌈2/5⌉×0.2 + ⌈2/4⌉×1 = 3.2, then 2 + ⌈3.2/5⌉×0.2 + ⌈3.2/4⌉×1 = 3.2. So R₂ = **3.2 ms**, within 6.`,
          },
          {
            ask: 'And τ3?',
            md: `Start at 3. Then 3 + ⌈3/5⌉×0.2 + ⌈3/4⌉×1 + ⌈3/6⌉×2 = 3 + 0.2 + 1 + 2 = 6.2. Then 3 + 2×0.2 + 2×1 + 2×2 = 9.4. Then 3 + ⌈9.4/5⌉×0.2 + ⌈9.4/4⌉×1 + ⌈9.4/6⌉×2 = 3 + 0.4 + 3 + 4 = **10.4 ms**.

That is past the 10 ms deadline, so you can stop iterating: τ3 misses.`,
          },
          {
            ask: 'What is a safe way forward?',
            md: `Don't ship it and hope. One option is to cut τ3's work: with C₃ = 2.5 ms the iteration gives 5.7, 6.9, 8.9, 9.9 and then 9.9 again, so R₃ = **9.9 ms**. That passes with 0.1 ms to spare, which is the same fragile position as before. A sturdier fix moves work out of the higher-rate tasks or lengthens a period. Either way, repeat the analysis and then confirm it with a GPIO measurement under load.`,
          },
        ],
        takeaway: `A task set with zero slack fails as soon as anything is added above its lowest task, even a 0.2 ms interrupt. Run the response-time analysis for every change that adds higher-priority work, before the firmware goes onto a board you rely on.`,
      },
      {
        t: 'widget',
        name: 'rtos-scheduler',
        props: { scenario: 'preemptive' },
        title: 'Try the worked example',
        caption:
          'Enter periods 4, 6, 10 and run times 1, 2, 3. First assign priorities "by importance", with the longest-period task highest, and find the missed deadline. Then assign them rate-monotonically and check that the lowest-priority task finishes exactly at t = 10.',
      },
      {
        t: 'predict',
        q: 'Two tasks: A (C = 2, T = 5) and B (C = 4, T = 10), both released at t = 0, deadlines equal to periods. U = 0.8. If you give **B** the higher priority ("it does more work, so it is more important"), what happens?',
        choices: [
          {
            t: 'A misses its first deadline: it starts at t = 4 and finishes at t = 6.',
            ok: true,
            why: 'B runs from 0 to 4 without being preempted. A then needs 2 ticks, but only 1 is left before its deadline at t = 5.',
          },
          {
            t: 'Both meet their deadlines, since utilisation is 0.8, below the two-task bound of 0.828.',
            why: 'The 0.828 guarantee applies to rate-monotonic priorities, and these are the reverse. Utilisation below 1 only says there is enough CPU time in total. Whether each deadline is met depends on the order in which that time is handed out.',
          },
          {
            t: 'B misses its deadline because A preempts it.',
            why: "With B at the higher priority, A can't preempt it at all.",
          },
        ],
        reveal:
          'Now try rate-monotonic priorities, with A higher. A runs 0 to 2, B runs 2 to 5, A runs 5 to 7, and B runs 7 to 8 (done at 8 ≤ 10). Everything meets its deadline with the same code and the same CPU. The priority assignment alone made the difference.',
      },

      `## Measuring with a GPIO and a logic analyser

That's the argument. Now for the measurement that checks it.

The first instinct is to print a timestamp, but a \`printf\` timestamp disturbs what it measures: formatting takes tens of microseconds, and the UART may block. A GPIO write takes well under a microsecond, and a logic analyser records it without affecting the firmware.

Here's what you can measure with pins:

- **Execution time.** Set a pin high at the start of the task body and low at the end. The pulse width is the execution time *plus* any preemption during it.
- **Period and jitter.** Measure from rising edge to rising edge. Jitter is the spread, so record max − min over thousands of cycles. The average won't show it.
- **Latency.** Put the stimulus (the button, or a signal-generator edge) on one channel and the response pin on another, then measure the gap.
- **Preemption.** Give each task and ISR its own pin. The stacked traces form a Gantt chart of the real schedule.

Two rules for a measurement you can trust. Sample at least ten times faster than the smallest interval you care about. And run the measurement **under worst-case load** (radio on, flash writes happening, all buttons mashed).

To get the numbers out, use the analyser's statistics, or export the edges and compute the histogram.`,
      {
        t: 'figure',
        caption:
          'An illustrative GPIO trace of a periodic task (proportions not to scale). The high time is execution plus any preemption, the period runs from rising edge to rising edge, and jitter is how far that edge moves from one period to the next.',
        svg: figGpioTrace,
      },
      {
        t: 'code',
        lang: 'c',
        status: 'hw',
        caption:
          'This is how you instrument a periodic task. It only means something with a logic analyser on GPIO 25. Nothing here has measured it for you.',
        code: C`#define DBG_SAMPLE_GPIO 25

static void sample_task(void *arg)
{
    TickType_t last = xTaskGetTickCount();
    for (;;) {
        gpio_set_level(DBG_SAMPLE_GPIO, 1);    /* rising edge: activation actually started */
        take_sample();
        gpio_set_level(DBG_SAMPLE_GPIO, 0);    /* falling edge: activation finished        */
        vTaskDelayUntil(&last, pdMS_TO_TICKS(10));
    }
}`,
        explain: [
          {
            lines: '7',
            md: "This is one register write. On the analyser, the time from rising edge to rising edge is the real period, and its spread is the task's release jitter.",
          },
          {
            lines: '9',
            md: `The high time is the response time of this activation. If it's sometimes much longer than usual, something preempted or blocked the task. Add a pin to the suspect and look for the overlap.`,
          },
        ],
      },
      {
        t: 'worked',
        title: 'Setting up a capture to measure jitter',
        problem: `You want to measure the release jitter of a 10 ms task over 10 000 periods, using the GPIO instrumentation above. You care about timing differences down to 50 µs. You also want a second channel on an ISR you suspect, and a third on a higher-priority task. Work out the sample rate, the capture length, the number of samples to record, and how much timing error the sampling itself adds.`,
        steps: [
          {
            ask: 'What sample rate does the ten-times rule give?',
            md: `The smallest interval you care about is 50 µs, so sample at least ten times faster: one sample every 5 µs, which is 1 / 5 µs = **200 000 samples per second** (200 kS/s).`,
          },
          {
            ask: 'How long must the capture run?',
            md: `10 000 periods × 10 ms = **100 s**.`,
          },
          {
            ask: 'How many samples is that?',
            md: `200 000 samples/s × 100 s = **20 million samples** per channel, or 60 million for three channels. Check that your analyser can hold or stream that much before you start. If it can't, split the run into shorter captures under the same load rather than lowering the sample rate.`,
          },
          {
            ask: 'How much error does the sampling add to one measured period?',
            md: `Each edge is placed to within one sample, 5 µs. A period is measured between two edges, so its error is at most about 2 × 5 = **10 µs**, comfortably under the 50 µs you care about.`,
          },
        ],
        takeaway: `The sample rate comes from the smallest interval you care about, the capture length from how many periods you need, and their product tells you whether the tool can hold the run. Check the sampling error against your resolution before you trust a jitter figure.`,
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: adding a debug pin and a probe',
        md: `Before you drive a pin as a debug output, check on the schematic that nothing else drives or uses it. If the board connects that pin to another part's output, your firmware and that part fight over the line. Avoid the chip's strapping pins, which affect how it boots, and pins already used by a peripheral.

Make the connections with the board unpowered. Connect the analyser's ground to the board's ground first, and check in the analyser's documentation that its inputs accept the board's logic level.

When you then measure under worst-case load, change one thing at a time (radio on, then flash writes), so that each change in the trace has one cause.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You run the GPIO measurement for an hour with the radio switched off. The longest period you see on a 10 ms task is 10.05 ms. What can you conclude about the shipped product, which uses the radio?',
            kind: 'concept',
            choices: [
              {
                t: 'Little yet: the worst case was not part of the run.',
                ok: true,
                why: `A measurement checks the analysis only under the load it was taken with. The radio adds high-priority tasks and interrupts you did not write, so the run has to be repeated with it on.`,
              },
              {
                t: 'Its jitter is at most 0.05 ms, measured over an hour.',
                why: `An hour of samples is plenty, but all of them come from a lighter load than the product sees. A long run doesn't make up for leaving the worst case out.`,
              },
              {
                t: "Its jitter is at most 0.05 ms plus the radio's average load.",
                why: `Adding an average to a maximum gives neither a worst case nor a typical value. Interference from the radio has to be measured while it happens, with the radio on.`,
              },
            ],
          },
        ],
      },

      `## Sizing the stack of each task

A deadline argument is void if a task overflows its stack, so stack sizing belongs in the same piece of work. For each task, go through four steps:

1. **Estimate.** Add the deepest call chain (the sum of its frames), the largest local buffers, the saved context, and anything library calls need. Formatted printing is the usual surprise.
2. **Over-allocate** at first, generously.
3. **Measure** with \`uxTaskGetStackHighWaterMark()\` after you've exercised the worst paths: error handlers, the longest log line, the deepest recursion.
4. **Set** the size to the peak usage plus a margin (25 to 50 % is common practice), and keep overflow checking enabled in development builds.

Watch the units. On ESP-IDF the high-water mark is reported in bytes. On upstream FreeRTOS it's in words.`,
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Reading the high-water mark too early',
        md: `The high-water mark only reflects paths that have **already run**. If you check it after ten seconds of idle operation, it says nothing about the error path that formats a 200-character message, or the once-a-day flash compaction.

Drive every worst-case path first, then read it.

Remember too that it measures the past. A stack that was 80 % used with one firmware version may overflow after a library update.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'How much margin should you leave on the CPU?',
        md: `Aim well below the theoretical limit. Below the Liu-Layland bound (about 70 %), the timing argument is trivial and it survives small changes.

Designs that pass only by exact response-time analysis with no slack (like the worked example) are correct on paper and fragile in practice: one new interrupt source breaks them.

If you need the last 20 % of the CPU, make the periods harmonic or buy a faster part.`,
      },

      {
        t: 'exercise',
        prompt:
          'Utilisation check. Four periodic tasks under rate-monotonic priorities: (C = 1 ms, T = 5 ms), (C = 2 ms, T = 20 ms), (C = 6 ms, T = 40 ms), (C = 20 ms, T = 100 ms). Compute the total utilisation as a decimal.',
        hints: [
          'Work out U = C/T for each task, then add the four values.',
          'The four values are 0.2 + 0.1 + 0.15 + 0.2.',
        ],
        answer: { type: 'number', value: 0.65, tol: 0.005 },
        solution:
          "Divide each C by its T and add: U = 0.20 + 0.10 + 0.15 + 0.20 = **0.65**.\n\nNow compare with the bound for n = 4, which is 4 × (2^(1/4) − 1) = 0.757. Since 0.65 ≤ 0.757, the set is guaranteed schedulable under RM.\n\n(The periods 5, 20, 40, 100 are not fully harmonic, because 100 is not a multiple of 40. So you couldn't have relied on the harmonic shortcut.)",
      },

      {
        t: 'exercise',
        prompt:
          "Response-time analysis with blocking. Take the worked example (τ1: C=1, T=4; τ2: C=2, T=6; τ3: C=3, T=10). Now τ2 shares a mutex with τ3, and τ3 can hold it for up to 1 time unit. What is τ2's worst-case response time, and does it still meet its deadline of 6?",
        hints: [
          'The blocking term B₂ is the longest critical section of a lower-priority task on a mutex that τ2 uses. Here that is 1.',
          'Start the iteration at C₂ + B₂ = 3, then add the interference from τ1, which is ⌈R/4⌉ × 1.',
          'Keep iterating until the value repeats.',
        ],
        answer: { type: 'number', value: 4, tol: 0 },
        solution:
          "The equation for τ2 is R₂ = C₂ + B₂ + ⌈R₂/4⌉×1. Start at 3 → 2 + 1 + ⌈3/4⌉ = 4 → 2 + 1 + ⌈4/4⌉ = 4. The value repeats, so **R₂ = 4 ≤ 6** and the deadline is met.\n\nTwo things to notice. τ1 can also be delayed if it ever uses that mutex. And τ3 already had zero slack, so any blocking term for τ3, or any ISR time that isn't in the model, breaks it.",
      },

      {
        t: 'exercise',
        prompt:
          'A task was created on ESP-IDF with a 4096-byte stack. After a full worst-case test run, `uxTaskGetStackHighWaterMark()` for it returns 312. How many bytes did the task use at its peak?',
        hints: [
          'The high-water mark is the smallest amount of stack that was ever *free*.',
          'On ESP-IDF the value is in bytes, so you can subtract it from the stack size directly.',
        ],
        answer: { type: 'number', value: 3784, tol: 0, unit: 'bytes' },
        solution:
          "The mark is the least free space there ever was, so peak use is the rest: 4096 − 312 = **3784 bytes**. That's 92 % of the stack, which is too close.\n\nFor a 25 % margin on the total, allocate at least 3784 / 0.75 ≈ 5045. Round that up to 5120 or 6144 bytes, then measure again.",
      },

      {
        t: 'widget',
        name: 'timer-lab',
        props: { mode: 'timer' },
        title: 'Timer resolution and your measurement',
        caption:
          "A periodic task's release time can't be any finer than the timer behind it. Work out the tick period for a given prescaler, then compare it with the jitter you intend to measure.",
      },

      `## A harder case: reading a jitter measurement`,
      {
        t: 'exercise',
        prompt:
          'You measure a 10 ms `vTaskDelayUntil` task on an ESP32 with a logic analyser over 10 000 periods: mean 10.000 ms, min 9.62 ms, max 10.41 ms, and three periods of about 20 ms. List the likely source of (a) the ±0.4 ms spread, (b) the 20 ms periods, and what you would measure next to confirm each.',
        hints: [
          'Think about what runs at a higher priority than your task, or runs with interrupts masked.',
          'What does `vTaskDelayUntil` do if the task was still running or blocked when its next release time came?',
          'If you put a second GPIO on a suspect, the cause shows up as an overlap between the two traces.',
        ],
        solution:
          "**(a) The spread.** This is release jitter. It comes from things that delay the task after its tick: higher-priority tasks and ISRs (Wi-Fi/Bluetooth if enabled), critical sections elsewhere that mask the tick, and flash operations that suspend code execution.\n\nNotice that one late release makes that period long and the next one short. That's why the min and max are roughly symmetric about the mean.\n\nTo confirm, toggle a pin in the suspected tasks and ISRs and look for overlap with the late edges. Also repeat the run with the radio off.\n\n**(b) The periods of about 20 ms.** Here a whole activation was skipped or merged. Either the task overran or was blocked past its next release (a mutex held by something slow, a blocking log call), or it was kept off the CPU for more than 10 ms.\n\nTo confirm, look at the *high time* of the same pin: was the previous activation abnormally long? In firmware, check the return value of `xTaskDelayUntil` and count the overruns.\n\nThree in 10 000 is exactly the kind of rate that an average hides and a hard deadline can't accept.",
      },

      {
        t: 'refs',
        items: [
          {
            title:
              'C. L. Liu and J. W. Layland: "Scheduling Algorithms for Multiprogramming in a Hard-Real-Time Environment", Journal of the ACM, 1973',
            url: 'https://dl.acm.org/doi/10.1145/321738.321743',
            note: 'Rate-monotonic optimality and the n(2^(1/n) − 1) bound. URL not load-tested here; search by title.',
          },
          {
            title:
              'Audsley, Burns, Richardson, Tindell, Wellings: "Applying New Scheduling Theory to Static Priority Pre-emptive Scheduling", Software Engineering Journal, 1993',
            url: 'https://ieeexplore.ieee.org/document/238595',
            note: 'Response-time analysis. URL not load-tested here; search by title.',
          },
          {
            title: 'FreeRTOS-Kernel: include/task.h (uxTaskGetStackHighWaterMark, xTaskDelayUntil)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel/blob/main/include/task.h',
          },
          {
            title: 'sigrok / PulseView (open-source logic analyser software)',
            url: 'https://github.com/sigrokproject/pulseview',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Three tasks have total utilisation 0.85 under rate-monotonic priorities. The Liu–Layland bound for n = 3 is 0.780. What can you conclude?',
        kind: 'concept',
        choices: [
          {
            t: 'Nothing yet: the bound is only sufficient, so an exact response-time analysis is needed.',
            ok: true,
            why: "Between the bound and 1.0, a task set may or may not be schedulable. The simple test can't tell you which, so you need an exact response-time analysis.",
          },
          {
            t: 'At least one task will miss a deadline, because 0.85 is above the bound.',
            why: "Failing a sufficient test doesn't prove failure. Sets with harmonic periods, for instance, are schedulable up to full utilisation.",
          },
          {
            t: 'The tasks meet all deadlines because 0.85 < 1.',
            why: 'Below 1 only means that enough CPU time exists in total. Fixed priorities may still hand it out in an order that makes some task late.',
          },
        ],
      },
      {
        q: 'Under rate-monotonic assignment, which task gets the highest priority?',
        kind: 'concept',
        choices: [
          {
            t: 'The one with the shortest period.',
            ok: true,
            why: "It has the least time to finish each activation, so it's the task that can least afford to be kept waiting.",
          },
          {
            t: 'The one with the longest execution time.',
            why: "Long-running work at high priority delays everything else for the longest. Under RM, execution time doesn't set the priority.",
          },
          {
            t: 'The one that is most important to the product.',
            why: "Importance isn't a timing property. An important task with a slack deadline loses nothing by waiting.",
          },
        ],
      },
      {
        q: 'A control loop has a constant 400 µs delay from sample to output on every cycle. Another has a delay that varies between 50 and 300 µs. Which statement is right?',
        kind: 'concept',
        choices: [
          {
            t: 'The first has higher latency but lower jitter, and is often the easier to control.',
            ok: true,
            why: 'A fixed delay is a known quantity in the loop model, so you can tune the controller for it. A varying delay acts as noise.',
          },
          {
            t: 'The second is strictly better, because both its average and its worst-case delay are smaller.',
            why: "Its worst case is smaller, but the variation changes the effective sample timing from cycle to cycle, and the controller can't compensate for that.",
          },
          {
            t: 'They are equivalent because both are under 1 ms.',
            why: 'Meeting a deadline is one requirement. Regularity is a separate one, and many signal and control algorithms depend on it.',
          },
        ],
      },
      {
        q: 'Why is a GPIO toggle preferred over a `printf` timestamp for measuring task timing?',
        kind: 'arch',
        choices: [
          {
            t: 'It costs well under a microsecond and never blocks, so it barely changes the timing being measured.',
            ok: true,
            why: "That's why it barely changes the timing you're measuring. Formatted output takes far longer, may take a lock, and can itself reorder the schedule.",
          },
          {
            t: 'A GPIO write has a higher interrupt priority than the UART, so it is never delayed.',
            why: "A register write isn't an interrupt and has no priority. What matters is how little processor time the instrumentation uses.",
          },
          {
            t: 'Logic analysers cannot decode UART.',
            why: 'They decode UART perfectly well. The problem is the cost of producing the text inside the firmware.',
          },
        ],
      },
      {
        q: 'In the response-time equation, what does the term ⌈R/Tⱼ⌉ × Cⱼ represent?',
        kind: 'concept',
        choices: [
          {
            t: 'CPU time taken by the releases of higher-priority task j during the response window.',
            ok: true,
            why: 'In a window of length R, task j can be released up to ⌈R/Tⱼ⌉ times, and each release costs Cⱼ.',
          },
          {
            t: 'The time the task spends blocked on a mutex held by lower-priority task j.',
            why: 'Blocking by lower-priority lock holders is the separate B term. In this sum, j ranges over higher-priority tasks, so the term is interference from above.',
          },
          {
            t: 'The context-switch overhead of every switch to and from task j, at Cⱼ per switch.',
            why: "Switch overhead isn't in the basic equation. It's usually folded into the C values.",
          },
        ],
      },
      {
        q: "A task's stack high-water mark is read once, 5 s after boot, and shows 60 % free. Why is that weak evidence?",
        kind: 'arch',
        choices: [
          {
            t: 'It only covers code paths that have run so far.',
            ok: true,
            why: 'The mark records the deepest use up to now. Rarely taken paths such as error handling may go deeper, so you have to drive the worst-case paths before the number means anything.',
          },
          {
            t: 'The kernel only refreshes the value at long intervals, so 5 s is too soon.',
            why: "There's no refresh interval. The value is computed on demand by scanning the stack for the untouched fill pattern.",
          },
          {
            t: 'It reports the free heap, not the free stack of the task.',
            why: "It's specifically the minimum free space of that task's stack.",
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 12
  {
    id: 'rtos-design',
    title: 'Designing inter-task communication',
    minutes: 50,
    summary: `How to decide who owns each piece of data, and when to pass messages or share memory. We also cover pipelines and back-pressure, drawing a task diagram, giving each peripheral one owner, and supervising tasks with a watchdog.`,
    skills: ['rtos-sk-design', 'rtos-sk-ipc-choose'],
    blocks: [
      `## Why the communication between tasks needs a design

The earlier lessons gave you the mechanisms: queues, semaphores, mutexes and critical sections. This lesson is about arranging them. Designing inter-task communication means deciding which task owns each piece of data and each peripheral, and how the other tasks reach it. Done well, it means most concurrency bugs can't be written in the first place.

What happens without such a design? Sharing grows one feature at a time. Picture a firmware that has grown to eleven tasks. Seven of them call \`uart_write\`, and five touch the I2C bus. A 40-field global "state" struct is read and written from everywhere, guarded by one mutex that's held for anything from 2 µs to 30 ms.

Each piece of that code can be correct on its own. Yet each new feature produces a new timing bug, and nobody knows what the system does when the SD card stalls.`,

      `## Start from ownership

The first design step is a question you ask about every piece of mutable data and every peripheral: **which single task owns it?**

The owner is the only code that reads or writes it. Everyone else asks the owner, by message. Three things follow from that:

- Data with one owner needs **no lock**, because there's nothing to race on.
- A queue transfers **a copy** (or transfers ownership of a buffer). Once it has sent, the sender has no claim on the data.
- A peripheral with one owner can't have interleaved transactions, and its error handling, retries and timeouts live in one place.

### When shared memory is still the right choice

**Shared memory with locks** is still right for a small amount of state that many tasks read often and that changes rarely, such as configuration or a status snapshot. Keep it small, protect it with one short lock, and always copy out a consistent snapshot.

Here's how the two approaches compare:

| | Message passing (queues) | Shared memory + lock |
|---|---|---|
| Coupling in time | decoupled: queue absorbs bursts | reader and writer contend directly |
| Failure modes | queue full, latency | races if a lock is forgotten, inversion, deadlock |
| Cost per interaction | copy + possible context switch | a few instructions if uncontended |
| Reviewability | interactions are visible as queue sends | any line may touch the shared data |`,
      {
        t: 'callout',
        kind: 'decision',
        title: '"One task owns each peripheral"',
        md: `Make this a project rule. The UART/log task owns the console, the bus task owns I2C, and the storage task owns flash. Other tasks hold a queue handle where they would otherwise hold a driver handle.

What you get from it:

- Most mutexes disappear from the design, and inversion and lock-order deadlock go with them.
- Access is serialised naturally.
- Each peripheral has one place to implement timeouts and recovery.

The cost is one task's stack and a queue hop of latency.

If a peripheral is used by exactly one task anyway, the rule is already satisfied. Don't add a task for its own sake.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Seven tasks write to the console through a shared mutex. You apply the ownership rule and give the console to one log task. Which of these does the new design still need?',
            kind: 'arch',
            choices: [
              {
                t: 'A queue into the log task.',
                ok: true,
                why: `The other tasks can no longer touch the UART, so they need a way to hand their text to the owner. A queue carries a copy and lets the sender carry on.`,
              },
              {
                t: 'The console mutex, kept for safety.',
                why: `Only the log task touches the UART now, so there is nothing for a lock to arbitrate. Keeping it brings back hold times and inversion for no benefit.`,
              },
              {
                t: 'Priority inheritance on the queue.',
                why: `Queues don't inherit priority, and nothing here needs it: no task holds the console while another waits for it.`,
              },
              {
                t: 'A recursive mutex inside the log task.',
                why: `A single task using a peripheral never contends with itself, so it needs no lock of any kind.`,
              },
            ],
          },
        ],
      },

      `## Pipelines and back-pressure

Once every piece of data has an owner, data has to move between owners. Most embedded data flows are **pipelines**: **ISR → acquisition task → processing task → output task**, joined by queues.

Three questions settle how a pipeline behaves:

1. **Rates.** Is the average consumption rate above the average production rate at every stage? If it isn't, no queue length saves you.
2. **Bursts.** How deep must each queue be to absorb the worst burst? (That's burst length × rate difference, as we computed in the queues lesson.)
3. **What happens when a queue is full?** This is [[Back-pressure]]: a full queue pushing back on whatever feeds it. You have to decide what happens here. If you don't, it gets decided by accident.

These are the policies you can choose from:

| Policy | How | Right when |
|---|---|---|
| **Block the producer** | send with a timeout | the producer can afford to wait (file reader, batch job). Never a sampling task or an ISR |
| **Drop newest** | send with timeout 0, count failures | old data is still valuable in order (a log) |
| **Drop oldest / overwrite** | length-1 queue with \`xQueueOverwrite\`, or pop-then-push | only the latest value matters (a setpoint, a display value) |
| **Coalesce** | merge into the pending item | events that add up (encoder counts, "dirty" flags) |

Whatever you choose, **count it**. A \`dropped\` counter that's visible in the status output turns an invisible data loss into one you can measure.`,
      {
        t: 'predict',
        q: 'A 100 Hz sampling task (priority 6) sends each sample with `xQueueSend(q, &s, portMAX_DELAY)`. The consumer (priority 3) writes to an SD card that occasionally stalls for 300 ms. The queue length is 8. What happens to the *sampling* during a stall?',
        choices: [
          {
            t: 'After 80 ms the queue is full and the sampler blocks in the send until the card recovers.',
            ok: true,
            why: "A blocking send passes the stall upstream. The 8 slots fill in 80 ms, and for the other 220 ms or so no samples are taken. The sampler's period is now decided by the SD card.",
          },
          {
            t: 'Sampling continues at 100 Hz; once the queue is full the newest samples are discarded.',
            why: "Discarding needs a send that doesn't wait. This one waits forever for space.",
          },
          {
            t: 'The kernel enlarges the queue.',
            why: 'Queue storage is fixed when the queue is created, and it never grows.',
          },
        ],
        reveal:
          'The back-pressure travelled all the way up to the task with the hard timing requirement. You have two ways out. Either size the queue for the stall (300 ms × 100 Hz = 30 items plus margin), or send with timeout 0 and count the drops. Either way, decide which loss the product can tolerate.',
      },
      {
        t: 'check',
        questions: [
          {
            q: 'An ISR reports encoder steps to a task through a queue, and the task sometimes falls behind. The task only needs the correct total movement. Which full-queue policy fits?',
            kind: 'arch',
            choices: [
              {
                t: 'Coalesce into the pending item.',
                ok: true,
                why: `Steps add up, so merging new ones into the item that is already waiting keeps the total exact, without blocking the ISR and without needing more slots.`,
              },
              {
                t: 'Block the producer until there is room.',
                why: `The producer is an ISR, and an ISR must never wait for a task. Blocking suits producers that can afford to wait.`,
              },
              {
                t: 'Drop the newest and count the drops.',
                why: `Every dropped item is lost movement, so the total the task works out would be wrong. A counter tells you it happened but doesn't restore the count.`,
              },
              {
                t: 'Overwrite with the latest value.',
                why: `Overwriting suits a value where only the latest matters, such as a setpoint. Each encoder report is a change, so overwriting loses all but the last one.`,
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Sizing a sample queue for a storage stall',
        problem: `A sampling task produces 200 samples per second, each a 12-byte \`sample_t\`, and sends them with timeout 0 to a storage task. The storage task can write 400 samples per second, but the card stalls for up to 250 ms, at most once a second. The queue currently holds 16 samples. Assume the queue is empty when a stall begins. How many samples are lost in a stall now, what length avoids losses, and what does it cost in RAM?`,
        steps: [
          {
            ask: 'How many samples arrive during one stall?',
            md: `200 samples/s × 0.25 s = **50 samples**, and the storage task takes none of them.`,
          },
          {
            ask: 'With 16 slots and timeout 0, how many are dropped?',
            md: `The first 16 fit, and the rest fail to send: 50 − 16 = **34 dropped samples** per stall. The sampler keeps its timing because the send never blocks, and the drop counter shows 34.`,
          },
          {
            ask: 'What length avoids drops, with some margin?',
            md: `At least 50. Adding 25 % margin gives 62.5, so round up to **64 slots**.`,
          },
          {
            ask: 'What does it cost, and does the backlog clear before the next stall?',
            md: `The queue storage is 64 × 12 bytes = **768 bytes**, plus the queue's own control structure. After the stall the backlog drains at 400 − 200 = 200 samples/s, so 50 samples clear in 50 / 200 = **0.25 s**, well before the next stall a second later.`,
          },
        ],
        takeaway: `Burst depth = production rate × stall time, and the drain time has to be shorter than the gap between stalls. Keep the timeout-0 send and the counter anyway, so a stall longer than you planned for costs counted samples and never the sampler's timing.`,
      },

      `## Drawing the task diagram

Before you write code, put the whole design on one page. Draw:

- a box per **task**, with its name, priority, period or triggering event, and stack size;
- an arrow per **queue / notification / semaphore**, labelled with the item type, the length and the full-policy;
- each **ISR** and what it signals;
- each **peripheral**, attached to exactly one owner;
- any **shared state**, with the lock that guards it and its maximum hold time.

Then check the drawing against the earlier lessons:

- Is every priority justified by a deadline?
- Does any task hold a lock while blocking?
- Is there a cycle of blocking sends?
- For each queue, what happens when it's full?
- Which task detects that another has died?`,
      {
        t: 'ascii',
        caption:
          'A task diagram for a small data logger. Notice that every peripheral has one owner, and every arrow has a length and a full-policy.',
        text: `  [timer ISR]──notify──►┌───────────────┐  q_samples (32 × sample_t,      ┌───────────────┐
                        │ sample  P6    │   drop newest + count)          │ process  P4   │
   ADC ◄───────────────►│ 10 ms period  │────────────────────────────────►│ event-driven  │
                        └───────────────┘                                 └───────┬───────┘
                                                                                  │ q_records (8 × record_t,
  [button ISR]─notify─►┌───────────────┐   q_log (16 × log_msg_t,                 │  block 100 ms, then count)
                       │ ui      P3    │    drop newest + count)                  ▼
   LEDs ◄─────────────►│ event-driven  │──────────────┐                  ┌───────────────┐
                       └───────────────┘              └─────────────────►│ storage  P2   │──► SD card
                               ▲                                         │ owns SD + UART│──► UART console
                               │ cfg snapshot (mutex, hold < 10 µs)      └───────────────┘
                       ┌───────┴───────┐
                       │ supervisor P7 │── feeds hardware watchdog only if every task checked in
                       └───────────────┘`,
      },

      `## Watchdog supervision of tasks

The last question on that checklist needs its own mechanism. A hardware [[Watchdog]] is a timer that resets the MCU if it isn't fed in time.

Where should the feed come from? If you feed it from a timer ISR or the idle task, you prove only that interrupts or the idle task still run. A deadlocked application would be kept alive forever.

Supervision should prove that **every important task is making progress**. It works like this:

- Each supervised task periodically reports in ("checks in"), and only from its main loop, after doing real work.
- A supervisor checks that every task has reported within its own allowed interval. Only then does it feed the hardware watchdog.
- If any task is late, the supervisor stops feeding (and, if possible, records which task), so the system resets into a known state.

ESP-IDF provides this as the **task watchdog (TWDT)**. A task subscribes with \`esp_task_wdt_add(NULL)\` and must then call \`esp_task_wdt_reset()\` within the configured timeout. The idle tasks are subscribed by default.`,
      {
        t: 'figure',
        caption:
          'An illustrative supervision timeline (times chosen for the drawing): the supervisor feeds the hardware watchdog only while every task has checked in recently. When the process task gets stuck, the feeds stop and the watchdog resets the MCU one timeout after the last feed.',
        svg: figSupervisor,
      },
      {
        t: 'widget',
        name: 'timer-lab',
        props: { mode: 'watchdog' },
        title: 'Feed, miss, reset',
        caption:
          'Choose a timeout and a feed interval. Then imagine the feed coming from a task that has deadlocked. The timeline shows what the watchdog does about it.',
      },
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          'Here is a supervised task on ESP-IDF that uses the task watchdog. `esp_task_wdt_add()` and `esp_task_wdt_reset()` were checked against `esp_task_wdt.h` in ESP-IDF v6.1. `s_samples` and `process()` come from the earlier producer/consumer example.',
        code: C`#include "esp_task_wdt.h"

static void process_task(void *arg)
{
    ESP_ERROR_CHECK(esp_task_wdt_add(NULL));          /* supervise the calling task */
    sample_t s;
    for (;;) {
        if (xQueueReceive(s_samples, &s, pdMS_TO_TICKS(1000)) == pdTRUE) {
            process(&s);
        }
        esp_task_wdt_reset();                         /* "I completed a loop" */
    }
}`,
        explain: [
          {
            lines: '5',
            md: `This registers the calling task with the task watchdog. From now on, if the task doesn't check in within the timeout, the TWDT reports it by name (and can be configured to panic and reset).`,
          },
          {
            lines: '8',
            md: 'The receive has a finite timeout that is shorter than the watchdog period. That way a task that is idle but healthy still loops and checks in. With `portMAX_DELAY`, a healthy task with no input would be reported as dead.',
          },
          {
            lines: '11',
            md: 'There is exactly one check-in, at the bottom of the loop. If the task deadlocks on a mutex inside `process()`, or spins forever, it never reaches this line.',
          },
        ],
      },
      {
        t: 'worked',
        title: 'Choosing the task watchdog timeout for the process task',
        problem: `Take \`process_task\` from the code above. Its receive waits at most 1000 ms, and you have measured \`process()\` at up to 200 ms on the worst input. The product requirement is that a stuck task is detected within 3 s. Choose a task watchdog timeout, and say how you would check it before you let it reset a device.`,
        steps: [
          {
            ask: 'What is the longest gap between two check-ins of a healthy task?',
            md: `After a check-in the loop goes back to \`xQueueReceive\`. In the worst case an item arrives a moment before the 1000 ms timeout, and then \`process()\` runs for 200 ms before the next \`esp_task_wdt_reset()\`. So the longest healthy gap is 1000 + 200 = **1200 ms**.`,
          },
          {
            ask: 'What limits the timeout from below, and what from above?',
            md: `From below, it must be longer than 1200 ms, or a healthy task under load is reported as dead. From above, a stuck task is reported one timeout after its last check-in, so the timeout can be at most **3 s**.`,
          },
          {
            ask: 'Pick a value.',
            md: `**2 s** sits between the two limits. It leaves 800 ms above the longest healthy gap, and a stuck task is reported at most 2 s after its last check-in, inside the 3 s requirement.`,
          },
          {
            ask: 'How do you check it safely?',
            md: `First run on a development unit with the watchdog set to report only, not to reset. Drive the worst input so that \`process()\` takes its longest, and confirm that no report appears. Then make the task stall on purpose (for example, have a test task hold a mutex that \`process()\` needs) and confirm the report names the task within about 2 s. Only then enable the reset.`,
          },
        ],
        takeaway: `The timeout must be longer than the longest healthy loop and shorter than the detection time you need. Measure the loop's worst case first, and see the watchdog fire on a deliberate stall before you let it reset anything.`,
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: turning on a watchdog reset',
        md: `A watchdog that resets too eagerly can trap a device in a reset loop: it restarts, a slow start-up path misses the first check-in, and it resets again before you can do anything about it.

So bring supervision in by stages. Start on a development unit with a generous timeout and the reset off, so the watchdog only reports. Exercise every slow path, start-up and the worst-case inputs included, and read the reports. Make sure you still have a way to reflash the board if the reset were to fire during start-up.

Then enable the reset, and roll it out to a few devices before the rest of a fleet, with the known-good image ready.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Feeding the watchdog to make the message go away',
        md: `When the watchdog complains, it's tempting to sprinkle \`esp_task_wdt_reset()\` (or a hardware watchdog feed) inside long loops, in a timer callback, or in an ISR. That silences the symptom and disables the protection.

A watchdog feed should be reachable only when the supervised work has really completed a cycle.

If a legitimate operation takes longer than the timeout, break it into steps that each make progress, or change the timeout for a stated reason.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A supervised task contains this loop while it waits for an SD card. What happens if the card never becomes ready?',
            kind: 'code',
            lang: 'c',
            code: C`while (!sd_ready()) {
    esp_task_wdt_reset();
    vTaskDelay(pdMS_TO_TICKS(10));
}`,
            choices: [
              {
                t: 'The task waits forever and the watchdog never notices.',
                ok: true,
                why: `The check-in inside the wait loop keeps telling the watchdog the task is healthy while it makes no progress at all. A check-in should only be reachable after a real cycle of work.`,
              },
              {
                t: 'The watchdog resets the device after its timeout.',
                why: `That would happen without the check-in inside the loop. With it, the watchdog hears from the task every 10 ms.`,
              },
              {
                t: 'The delay lets the idle task feed the watchdog instead.',
                why: `The idle task's check-in only shows that the idle task runs. This task is subscribed on its own, and it is the call inside the loop that keeps its entry quiet.`,
              },
              {
                t: 'The kernel times the loop out after the watchdog period.',
                why: `The kernel has no idea this loop is a wait. It sees a task that delays and runs normally, and nothing times it out.`,
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'security',
        title: 'Why this matters for secure firmware',
        md: `Concurrency design is also a security property. Here are three ways it goes wrong:

- A check-then-act race between "verify" and "use" lets an attacker change the data in between. This is a time-of-check-to-time-of-use flaw.
- A blocking send on an attacker-fed queue is a denial of service, and it can starve the task that enforces a timeout or a lockout.
- An unbounded queue or allocation driven by external input exhausts memory.

In designs for competitions such as MITRE's eCTF, keep the security-relevant state owned by one task, make validation and use a single step on a private copy, and bound every queue, timeout and retry.`,
      },

      {
        t: 'exercise',
        prompt:
          'An acquisition ISR produces 2000 samples/s continuously. A processing task handles samples in batches and is fast on average, but once per second it is held off for up to 15 ms by a higher-priority radio task. Between those stalls it can process 5000 samples/s. What is the minimum queue length (in samples) so that nothing is dropped during a stall?',
        hints: [
          'During the stall the consumer processes nothing, so everything the ISR produces has to sit in the queue.',
          'The number of items produced during the stall is the production rate × the stall time.',
        ],
        answer: { type: 'number', value: 30, tol: 0, unit: 'samples' },
        solution:
          'During a 15 ms stall the ISR produces 2000 × 0.015 = **30 samples**, and none are consumed. So the queue has to hold 30.\n\nDoes the backlog clear before the next stall? Afterwards it drains at 5000 − 2000 = 3000/s, which takes 10 ms. That is long before the next stall a second later.\n\nIn practice, use 48 or 64 for margin. At this rate a stream buffer or a queue of small blocks would also be a better carrier than one queue item per sample.',
      },

      {
        t: 'exercise',
        prompt:
          'Redesign the opening problem. Seven tasks call `uart_write` directly (guarded by a mutex that is sometimes held for 30 ms while a long line drains), and a control task at priority 8 occasionally logs. Describe the new structure, the message type, the full-queue policy, and what you have gained.',
        hints: [
          'Apply the ownership rule. Which code should be the only code that touches the UART?',
          'Should a priority-8 control task ever have to wait for a UART?',
          "Think about what goes in the queue: a pointer to the caller's buffer, or a copy of the text?",
        ],
        solution:
          '**Structure.** One low-priority *log task* owns the UART. Other tasks call `log_post()`, which formats into a small fixed-size message (`typedef struct { uint8_t len; char text[63]; } log_msg_t;`) and sends it **by value** to a queue of, say, 16 messages with **timeout 0**. The log task blocks on the queue and writes each message to the UART at its own pace.\n\n**Full policy.** Drop the newest message and increment a `log_dropped` counter. The log task reports the count when it catches up ("[12 messages lost]"). Logging must never be allowed to block the control task.\n\n**What you gained.**\n\n- The UART mutex is gone. That removes the inversion, and it removes the deadlock you could get by logging while holding other locks.\n- Lines can never interleave.\n- The priority-8 task spends a bounded few microseconds copying a message, where it used to wait up to 30 ms.\n- The slow drain happens at low priority, in leftover CPU time.\n\n**What it cost.** 16 × 64 bytes of queue storage plus one stack. Log output can also lag or be lost under load, but that trade is now explicit and counted.',
      },

      `## A harder case: reviewing a whole design`,
      {
        t: 'exercise',
        prompt:
          'Review this design for a battery-powered sensor node and list every concern, most serious first: a 1 kHz sampling task (priority 3); a filter task (priority 5) fed by a queue of length 4 with `portMAX_DELAY` sends; a radio task (priority 7) that takes a "data" mutex, transmits for up to 50 ms, then gives it; the filter task writes results into the same "data" struct under that mutex; the hardware watchdog is fed from a 100 ms software timer callback.',
        hints: [
          'Start by checking the priorities against the periods.',
          'Look for every place where something with a deadline can be made to wait for something slow.',
          'Ask what the watchdog actually proves when it gets fed.',
        ],
        solution:
          "1. **The watchdog proves nothing about the application.** It's fed from a timer callback, which keeps running even if all three tasks deadlock. Supervise the tasks, and feed only when all of them have checked in.\n2. **The radio holds the data mutex for 50 ms of transmission.** The filter task blocks for up to 50 ms. With a queue of only 4 and a blocking send, the 1 kHz sampler stalls 4 ms later, so up to about 46 samples are never taken. The fix: the radio takes a snapshot under the mutex (microseconds) and transmits from its private copy. Or the filter sends its results to the radio through a queue, and the shared struct disappears.\n3. **The priorities are inverted relative to the rates.** The 1 kHz sampler has the *lowest* priority of the three, so any CPU burst in the filter or the radio delays sampling and adds jitter. Sampling should be highest (or done in a timer ISR), with the radio's slow work lowest.\n4. **`portMAX_DELAY` on the sampler's send** lets a downstream stall stop the acquisition silently. Use timeout 0 and count the drops, and size the queue for the worst stall you decide to tolerate.\n5. **A 1 kHz task period** needs a tick of at least 1 kHz or a hardware timer. With a 100 Hz tick, `vTaskDelayUntil` can't schedule it at all.\n6. **Battery.** A 1 kHz tick and wake-up may dominate the power budget. Consider timer/DMA-driven acquisition with a batch hand-off.",
      },

      {
        t: 'refs',
        items: [
          {
            title:
              'Mastering the FreeRTOS Real Time Kernel — queue management and resource management chapters (gatekeeper tasks)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel-Book',
          },
          {
            title: 'ESP-IDF: Watchdogs — documentation source (interrupt watchdog and task watchdog)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/system/wdts.rst',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Why does giving a peripheral a single owner task remove the need for a mutex on it?',
        kind: 'arch',
        choices: [
          {
            t: 'Only one execution context ever touches it.',
            ok: true,
            why: "With no second accessor, there's nothing to exclude. The ordering of requests comes from the queue.",
          },
          {
            t: 'Owner tasks run with interrupts disabled.',
            why: 'Owner tasks run as normal tasks, with interrupts enabled. Nothing is masked to protect the peripheral.',
          },
          {
            t: 'Queues contain a hidden mutex that protects the peripheral.',
            why: 'A queue protects its own storage and knows nothing about the peripheral behind it.',
          },
        ],
      },
      {
        q: 'A display should always show the most recent temperature; stale values are useless. Which hand-off fits?',
        kind: 'arch',
        choices: [
          {
            t: 'A length-1 queue written with `xQueueOverwrite`.',
            ok: true,
            why: 'The newest value replaces any unread one. So the reader always gets the latest value, and the writer never blocks.',
          },
          {
            t: 'A long queue with a blocking send so nothing is lost.',
            why: "Keeping every value makes the display fall further behind whenever it's slower than the producer.",
          },
          {
            t: 'A counting semaphore.',
            why: 'A semaphore only carries a count. The display needs the temperature value itself.',
          },
        ],
      },
      {
        q: 'A hardware watchdog is fed from the idle task hook. What failure does this *fail* to detect?',
        kind: 'concept',
        choices: [
          {
            t: "Two application tasks deadlocked on each other's mutexes.",
            ok: true,
            why: 'Deadlocked tasks are blocked and use no CPU. So the idle task runs more than ever and keeps feeding the watchdog.',
          },
          {
            t: 'A high-priority task stuck in an infinite loop that never blocks.',
            why: 'This one is caught. A spinning task starves the idle task, so the feeds stop.',
          },
          {
            t: 'The CPU clock stopping.',
            why: 'If nothing executes, nothing feeds the watchdog, and a watchdog with its own independent clock expires.',
          },
        ],
      },
      {
        q: 'In a pipeline ISR → queue → task, the queue is full when the ISR has a new item. What can the ISR do?',
        kind: 'code',
        choices: [
          {
            t: 'Fail the send immediately and apply a policy: count the drop, or overwrite/coalesce.',
            ok: true,
            why: "An ISR can't wait. `xQueueSendFromISR` returns an error on a full queue, and the handler then has to decide what loss is acceptable: count the drop, overwrite, or coalesce.",
          },
          {
            t: 'Wait inside the handler until the task has made room in the queue.',
            why: "Interrupt handlers can't block, because there's no task context to suspend.",
          },
          {
            t: 'Call `xQueueReset` to empty the queue, so that the newest item always fits.',
            why: "That throws away everything pending, including data the consumer was about to use. It isn't a considered overflow policy.",
          },
        ],
      },
      {
        q: 'Which is a sign that shared memory with a lock is a reasonable choice instead of a queue?',
        kind: 'arch',
        choices: [
          {
            t: 'A small configuration struct, read by many tasks and changed rarely.',
            ok: true,
            why: 'Many readers of slowly changing state would be awkward to serve with messages. And a snapshot copied out under a lock held for microseconds causes negligible blocking.',
          },
          {
            t: 'A continuous stream of sensor samples from one producer to one consumer.',
            why: 'A one-way data stream is exactly what a queue or stream buffer models, and the buffering comes for free.',
          },
          {
            t: 'Any data that is touched by an ISR as well as by a task.',
            why: "An ISR can't take a mutex at all. ISR hand-offs use FromISR queue or notification calls, or a short critical section.",
          },
        ],
      },
      {
        q: 'A firmware accepts commands from a network into an unbounded linked list that a worker drains. What is the concern?',
        kind: 'security',
        choices: [
          {
            t: 'An outside sender can grow the list until memory is exhausted.',
            ok: true,
            why: 'Allocation that is driven by input and has no bound is a denial-of-service path. Every externally fed buffer needs a bound and a full-policy. A fixed-length queue with a defined overflow behaviour limits the damage.',
          },
          {
            t: 'A linked list is slower to walk than an array, so commands are handled late.',
            why: 'Speed is secondary here. The concern is about what an outside sender can make the device do, and walking speed has no bearing on that.',
          },
          {
            t: 'The worker should run at the highest priority to keep the list short.',
            why: 'Raising the priority lets attacker-controlled work starve everything else, which makes the problem worse.',
          },
        ],
      },
    ],
  },
];

export default { lessons } satisfies SectionPart;
