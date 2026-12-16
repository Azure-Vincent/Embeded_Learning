// Debugging, part A: bench instruments and the debug UART.
// Nothing here was run on physical hardware. Host programs marked host-tested were compiled and run with gcc.

import type { GlossaryTerm, Lesson, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const skills: Skill[] = [
  {
    id: 'dbg-dmm-use',
    name: 'Choose the right multimeter mode and interpret what the reading does and does not prove',
    track: 'hardware',
  },
  {
    id: 'dbg-scope-setup',
    name: 'Set up probe, timebase and trigger on an oscilloscope to capture an analog fault',
    track: 'hardware',
  },
  {
    id: 'dbg-la-capture',
    name: 'Choose sample rate, threshold and trigger for a logic-analyser capture and decode it',
    track: 'hardware',
  },
  { id: 'dbg-uart-find', name: 'Find and safely connect to the debug UART of an unfamiliar board', track: 'hardware' },
];

const lessons: Lesson[] = [
  // ------------------------------------------------------------------ 1
  {
    id: 'dbg-multimeter',
    title: 'Measure before you guess: method and the multimeter',
    minutes: 35,
    summary: `A debugging method that narrows the fault down with every measurement, and what each multimeter mode tells you about your circuit.`,
    skills: ['dbg-dmm-use'],
    blocks: [
      `## Why a debugging method comes before the instruments

Hardware debugging means finding out, by measurement, why a board doesn't behave the way it was designed to. Picture a newly soldered board that shows no sign of life: no LED, no serial output. It has a few hundred possible causes. It could be a regulator, a solder bridge, a reversed part, the firmware, the cable or the USB port.

With that many suspects, what do you do first? Changing things at random doesn't get you closer to the answer. Each change you make without a measurement adds a second unknown on top of the first, so you end up knowing less than when you started.

The method that does close in on the fault is the same one you'd use for software, applied to voltages:

1. **State what should be true.** "The 3V3 net should be at 3.3 V. The reset pin should be high. The crystal should be oscillating."
2. **Measure the cheapest, most dividing fact first.** A fact is dividing if either answer removes about half the possibilities. "Is there 3.3 V on the MCU's supply pin?" is dividing, because yes and no each rule out a large group of causes. "Does it work if I reflash?" isn't.
3. **Write down what you measured**, with the probe points. Memory is a poor instrument.
4. **Change one thing**, and predict the result before you look.

On a dead board, the order that pays off is **power, reset, clock, then code.** Here's the reasoning. A processor with a bad supply rail, or one that's held in reset, or one with no clock, doesn't run a single instruction. Until those three are right, nothing you do in firmware can matter.`,
      {
        t: 'callout',
        kind: 'why',
        md: `Each instrument in this section answers a different kind of question.\n\n- A multimeter answers "what is the *average* level here?".\n- An oscilloscope answers "what is the *shape* of this voltage over time?".\n- A logic analyser answers "what *bits* went past?".\n- A debug probe answers "what is the *processor* doing?".\n\nMost wasted bench time comes from asking one instrument a question that belongs to another.`,
      },
      `## What a multimeter is, and what each mode does to your circuit

A **digital multimeter** (DMM) is a slow, accurate voltmeter with circuits in front of it that turn other quantities into a voltage. It takes a few readings per second, and each number it shows you is an average over one of those readings.

When you turn the dial you aren't only choosing what to display. The mode you select decides what the meter connects to your circuit, and that's the part people get wrong.

| Mode | What the meter does to your circuit | Circuit powered? | What the reading tells you |
|---|---|---|---|
| DC volts | Connects a very high resistance (typically around 10 MΩ) between the probes | Yes | Average voltage between the two points |
| Continuity | Sources a small test current and beeps when resistance is below a few tens of ohms | **No** | Two points are the same net, or shorted |
| Resistance | Sources a known small current, measures the voltage it produces | **No** | Resistance of *everything* between the probes, including parallel paths |
| Diode | Sources about a milliamp and shows the voltage drop | **No** | Forward voltage of a junction (roughly 0.5 to 0.7 V silicon, about 0.2 to 0.4 V Schottky, higher for LEDs); "OL" in reverse |
| DC current | Puts a small **shunt resistor** between the probes and measures the drop across it | Yes, with the meter in *series* | Average current through the meter |

Three consequences follow directly from that table.

**Voltage is measured in parallel, current in series.** In volts mode the meter is nearly an open circuit, so touching it across a part changes almost nothing. In current mode it's nearly a short circuit, so it has to take the place of a piece of wire: you break the circuit and let the meter bridge the gap. If you put a meter in current mode across a power rail instead, you've shorted the rail through the meter's fuse.

**Resistance and continuity need the power off.** Both modes work by injecting the meter's own current and seeing what voltage results. A powered circuit adds current of its own, and then the reading means nothing. You can also push current into a pin that didn't expect it.

**In-circuit resistance is never just one part.** The meter can't pick out one component. It measures every path between the probes. So a 10 kΩ pull-up measured on the board has the rest of the circuit in parallel with it, and it reads 10 kΩ *or less*.`,
      {
        t: 'ascii',
        text: `   VOLTS: meter in parallel            CURRENT: meter in series
                                         (break the circuit, meter bridges the gap)
   3V3 ----+--------[ load ]---+         3V3 ----(A)-----[ load ]---+
           |                   |              shunt inside           |
          (V) ~10 Mohm         |              the meter              |
           |                   |                                     |
   GND ----+-------------------+         GND ------------------------+`,
        caption: `The two ways a meter joins a circuit. In volts mode it sits alongside the load and barely disturbs it. In current mode it becomes part of the circuit.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'With the meter set to DC current, you touch the probes across the 3V3 rail and GND of a powered board. What happens?',
            kind: 'circuit',
            choices: [
              {
                t: `The rail is shorted through the meter's shunt`,
                ok: true,
                why: `In current mode the meter is a near-short, so placing it across the rail gives the supply a low-resistance path to ground. The meter's fuse blows, or the rail collapses and the regulator or USB port is stressed.`,
              },
              {
                t: 'The meter shows the current the whole board draws',
                why: `For that, the board's current has to flow through the meter, which means breaking the circuit and letting the meter bridge the gap. Touching the probes across the rail puts the meter alongside the load instead.`,
              },
              {
                t: 'Very little, because a meter across a part barely disturbs it',
                why: `That's true in volts mode, where the meter is about 10 MΩ. The current mode connects a small shunt resistor between the probes, which is close to a wire.`,
              },
              {
                t: 'It reads zero, since no current flows between the two probes',
                why: `Current flows whenever a conducting path joins two points at different voltages. In this mode the meter is a very low-resistance path between 3.3 V and 0 V.`,
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: `When the meter's 10 MΩ starts to matter`,
        problem: `You want to check the midpoint of a divider made of two 1 MΩ resistors across a 3.30 V rail. High-value resistors like these keep the divider's own current small. With nothing attached, the midpoint sits at 1.65 V. Your meter in DC volts presents about 10 MΩ between its probes. What does it read, and should you trust that reading?`,
        steps: [
          {
            ask: 'Where does the meter connect, and what does that do to the divider?',
            md: `In volts mode the meter goes in parallel, here across the lower 1 MΩ resistor (midpoint to ground). Its 10 MΩ now shares the lower leg with that resistor, so the lower leg is no longer 1 MΩ.`,
          },
          {
            ask: 'What resistance is the lower leg now?',
            md: `Two resistances in parallel: 1 MΩ × 10 MΩ / (1 MΩ + 10 MΩ) ≈ 0.909 MΩ.`,
          },
          {
            ask: 'What voltage does the divider give with that leg?',
            md: `3.30 V × 0.909 / (1 + 0.909) ≈ 1.571 V. The meter reads about 1.57 V, which is 0.08 V below the unloaded 1.65 V, an error of about 4.8 %.`,
          },
          {
            ask: 'How would the same meter behave on a 100 kΩ divider?',
            md: `The lower leg becomes 100 kΩ × 10 MΩ / (100 kΩ + 10 MΩ) ≈ 99.0 kΩ, and the midpoint reads 3.30 V × 99.0 / (100 + 99.0) ≈ 1.64 V, an error of about 0.5 %. That's why the meter's resistance goes unnoticed on most logic and supply nodes.`,
          },
        ],
        takeaway: `Volts mode barely disturbs a node whose resistances are far below the meter's 10 MΩ. When they're within about a factor of ten of it, work out the loaded value first, and compare the reading with that before you decide something on the board is wrong.`,
      },
      `## Five ways you'll use the meter on real hardware

**Finding ground.** Put the meter in continuity mode and hold one probe on a known ground: the USB connector shell, a mounting hole ring, or the negative terminal of a large capacitor. Touching the other probe around the board then finds every other ground point in seconds. You'll use this in the UART lesson to identify an unlabelled header.

**Shorts before power.** Before you power up a board you built for the first time, measure the resistance from each supply rail to ground with the power off. A reading near 0 Ω is a solder bridge or a reversed part. A reading of a few hundred ohms or more is usually fine. You'll often see the reading climb for a second. That's the meter charging the rail's capacitors, and it's a good sign.

**Rails at the pin, not at the regulator.** Measure the supply voltage at the microcontroller's own supply pin or at its decoupling capacitor. The voltage at the regulator output proves the regulator works. It says nothing about the trace, the ferrite bead or the solder joint between there and the chip, and any of those can be the fault.

**Diode mode on an unpowered pin.** With the red probe on ground and the black probe on an I/O pin, the meter usually reads around 0.5 to 0.7 V. That's because you're forward-biasing the pin's protection diode to ground. A pin that reads 0 V is shorted to ground. A pin that reads open when its neighbours read 0.6 V may have lost its bond or its solder joint. Treat this as a quick comparative test between pins. It isn't a specification.

**Current tells you whether the chip is alive.** A microcontroller in reset, or with no clock, draws a different current from one that's running. Compare the total board current with the typical figures in the datasheet's electrical characteristics table. A bench supply with a current limit and a current display does the same job, and you don't have to break the circuit to use it.`,
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Leads left in the current jack',
        md: `Most meters have a separate socket for current. Suppose you finish a current measurement, leave the red lead in that socket, and then put the probes across the 5 V rail to check its voltage. The dial may say volts, but the lead is still wired to the shunt, so the meter is still a near-short and it's now connected across the supply.\n\nAt best the meter's fuse blows. At worst the rail collapses, the regulator overheats, or a USB port shuts down.\n\nMake it a habit: the red lead goes back to the V jack the moment a current measurement ends.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Before the first power-up of a board you built, you measure 3V3 to GND with the power off. The meter shows 0.8 Ω and the reading stays there. What do you do next?',
            kind: 'circuit',
            choices: [
              {
                t: 'Keep it unpowered and look for a bridge or reversed part',
                ok: true,
                why: `A reading near 0 Ω that doesn't climb is a short. Powering a shorted rail heats the regulator and the short itself, so you find it while the power is still off.`,
              },
              {
                t: 'Power it up, since a rail is a large copper area and reads low',
                why: `A copper plane is low resistance along its own net, but the rail and ground are separate nets. A healthy rail reads hundreds of ohms or more to ground once its capacitors have charged.`,
              },
              {
                t: 'Wait a few seconds for the capacitors to charge, then power up',
                why: `Charging shows as a reading that climbs. A reading that sits at 0.8 Ω has nothing left to charge and isn't going to change.`,
              },
              {
                t: 'Power it up and measure the rail in DC volts to confirm the fault',
                why: `The resistance reading has already told you about the fault. Applying power adds current and heat to it without giving you information you need at this point.`,
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: before the probes touch a board',
        md: `Set the dial and check which sockets the leads are in before a probe touches anything, never while it's on the circuit. Resistance, continuity and diode modes go on an unpowered board only, because otherwise the meter's test current and the board's supply meet in your measurement and in the pins.\n\nOn fine-pitch parts, a probe tip that slips between two pins shorts them together while the board is powered. Where you can, measure on a test point, a decoupling capacitor pad or a resistor end instead of the chip's legs, and steady your hand against the bench. For a measurement you'll repeat, solder a short wire or attach a hook clip with the power off, then switch on.\n\nFor the first power-up of a board you built, use a bench supply with a current limit set a little above what the board should draw. A short you missed then only pulls the supply into its limit, instead of heating parts until something fails.`,
      },
      `## Worked example: a rail that is "fine"

Here's the situation. A sensor board resets whenever its radio transmits, and a multimeter reads **3.29 V** on the 3V3 rail. Does that reading clear the power supply?

It doesn't, because the meter averages over a few hundred milliseconds. To see how much that hides, suppose the rail really drops to 2.6 V for 300 µs at the start of each transmission, once per second. In each second the rail then spends 999.7 ms at 3.30 V and 0.3 ms at 2.60 V. Weight each voltage by its time and divide by the full 1000 ms:

\`(3.30 × 999.7 + 2.60 × 0.3) / 1000 = 3.2998 V\`

The meter displays 3.30 V, and it's telling the truth about the average. The dip changed the result by a fifth of a millivolt. Meanwhile the brown-out detector, the circuit in the chip that resets it when the supply falls too low, reacts in microseconds and resets the chip anyway.

So a multimeter can prove a rail is **wrong**. It can't prove a rail is **always right**. For that you need an oscilloscope, which is the next lesson.`,
      {
        t: 'figure',
        caption: `The rail from the worked example, not to scale: two 300 µs dips to 2.60 V, one second apart, each crossing a brown-out level drawn for illustration. The meter averages over the whole second and shows 3.30 V.`,
        svg: `<svg viewBox="0 0 640 240" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><line x1="80" y1="40" x2="80" y2="180" stroke="var(--line)"/><line x1="80" y1="180" x2="620" y2="180" stroke="var(--line)"/><text x="72" y="75" text-anchor="end" fill="currentColor">3.30 V</text><text x="72" y="155" text-anchor="end" fill="currentColor">2.60 V</text><line x1="80" y1="120" x2="620" y2="120" stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="616" y="112" text-anchor="end" fill="currentColor">brown-out level</text><path d="M80 70 H196 V150 H204 V70 H516 V150 H524 V70 H620" fill="none" stroke="var(--sig1)" stroke-width="2.5"/><text x="214" y="168" fill="currentColor">300 µs dip: the chip resets</text><path d="M200 194 V202 H520 V194" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="360" y="226" text-anchor="middle" fill="currentColor">one second: the meter shows 3.30 V</text><text x="620" y="200" text-anchor="end" fill="var(--muted)">time</text></svg>`,
      },
      {
        t: 'predict',
        q: 'A 10 kΩ pull-up resistor connects an I2C line to 3V3. With the board unpowered, you put the meter in resistance mode across the resistor, in circuit. The board also has two other devices on that line. What do you expect to read?',
        choices: [
          {
            t: 'Exactly 10 kΩ, because that is the resistor between the probes',
            why: `The meter can't tell which path its test current took. It measures every route from one probe to the other, and the resistor is only one of those routes.`,
          },
          {
            t: '10 kΩ or less',
            ok: true,
            why: `There are other paths between the two nets, through the unpowered chips' protection structures and the supply network. They're in parallel with the resistor, and adding parallel paths can only lower the total.`,
          },
          {
            t: 'More than 10 kΩ, because the chips add resistance in series',
            why: `For the chips to be in series, they'd have to sit between a probe and the resistor. Your probes are directly on the resistor's two pads, so everything else is alongside it.`,
          },
        ],
        reveal: `Parallel resistance is always lower than the smallest branch, so a reading clearly below 10 kΩ doesn't mean the resistor is faulty.\n\nIf you need to measure one part with certainty, lift one of its legs so that only one path remains. While the part is still in circuit, the conclusions you can rely on are the extreme ones: about 0 Ω means a short, and a reading far *above* the marked value means the part or a joint is open.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Why not start with the oscilloscope?',
        md: `A scope shows more, but it takes longer to set up and it's easier to misread. On a dead board the first questions are DC ones: is there a short, is the rail present, is reset released? A meter answers each of those in five seconds with no settings to get wrong.\n\nReach for the scope when the meter says everything is fine and the board still misbehaves. That combination tells you the fault is in the *time* dimension, which is the part the meter averages away.`,
      },
      {
        t: 'widget',
        name: 'circuit-debug',
        props: { scenario: 'missing-ground' },
        caption: `Use the virtual probes the way you'd use a real meter: say what each node should read first, then measure it.`,
      },
      {
        t: 'exercise',
        prompt: `You want to know how much current a board draws from a 3.30 V supply. You put a meter in series on its mA range. The meter's manual gives the **burden voltage** on that range as 1.0 mV per mA. The board draws 180 mA.\n\nWhat voltage does the board actually receive while you are measuring? Answer in volts.`,
        hints: [
          `The shunt inside the meter sits in series with the board. What does a resistor in series with a load do to the voltage the load receives?`,
          `Burden voltage = current × (mV per mA). Here that's 180 mA × 1.0 mV/mA.`,
          `Subtract the burden voltage you worked out from the 3.30 V supply.`,
        ],
        answer: { type: 'number', value: 3.12, tol: 0.011, unit: 'V' },
        solution: `The shunt drops 180 mA × 1.0 mV/mA = 180 mV. That comes out of what the supply provides, so the board sees 3.30 − 0.18 = **3.12 V**.\n\nThat's close to the brown-out threshold of some 3.3 V parts, so the act of measuring can make a marginal board fail. You have two ways round it. Use the highest current range that still gives you enough resolution, because its shunt is smaller. Or measure the drop across a small resistor you place yourself.`,
      },
      {
        t: 'worked',
        title: 'Choosing a current range that will not brown out the board',
        problem: `A board runs from a 3.30 V supply and draws up to 250 mA. In this example its microcontroller needs at least 3.0 V. Your meter's manual gives a burden of 1.0 mV per mA on the mA range and 0.1 mV per mA on the 10 A range, and both ranges accept 250 mA. Which range do you use for the measurement?`,
        steps: [
          {
            ask: 'What does the mA range take from the rail at the highest current?',
            md: `250 mA × 1.0 mV/mA = 250 mV. The board receives 3.30 − 0.25 = 3.05 V.`,
          },
          {
            ask: 'How much margin does that leave?',
            md: `3.05 − 3.0 = 0.05 V. A brief rise in current, or the supply's own tolerance, uses that up, and the board may reset because you're measuring it.`,
          },
          {
            ask: 'What does the 10 A range take?',
            md: `250 mA × 0.1 mV/mA = 25 mV. The board receives 3.30 − 0.025 = 3.275 V, which leaves 0.275 V of margin.`,
          },
          {
            md: `Use the 10 A range. Its display has coarser resolution, so check that the reading still has enough digits for the question you're asking. If it doesn't, measure the drop across a small resistor of your own, as in the exercise above.`,
          },
        ],
        takeaway: `Work out the burden voltage at the highest current the board draws before you connect the meter, and pick the range that keeps the rail inside the part's supply range, so the measurement can't cause the fault you're looking for.`,
      },
      `## Putting it together: a measurement plan for a dead board

Now apply the method to a whole board. A custom board with a USB connector, a 3.3 V regulator and a microcontroller shows no sign of life. The USB port's current is limited, so nothing is hot.

Write down the first six measurements you'd make, in order. For each one, give the reading you expect and what a wrong reading would mean. Then compare with the plan below, which is one reasonable answer:

1. **Power off: resistance 3V3 to GND.** Expect well above 100 Ω, rising. Near zero means a short: inspect for bridges, reversed capacitors, a chip rotated by 180°.
2. **Power off: resistance VBUS (5 V) to GND.** The same reasoning, applied to the input side.
3. **Power on: DC volts on VBUS at the regulator input.** Expect about 5 V. If it's missing, suspect the connector, the cable or a fuse.
4. **DC volts on the regulator output.** Expect 3.3 V. Low means overload or a bad regulator. Zero with a good input means the enable pin or the part itself.
5. **DC volts at the MCU supply pin and at its reset pin.** Expect 3.3 V on both for a part with an active-low reset. A low reset pin means the chip is being held in reset, so look at the reset circuit and the debug connector.
6. **Board current.** Compare it with the datasheet's typical run-mode figure. Far too low suggests the core isn't running, which points at reset or clock. The clock itself needs a scope, and probing a crystal can stop it, which the next lesson explains.

Notice that the plan follows power, reset, clock in that order. Only after all three check out is it worth suspecting the firmware.`,
      {
        t: 'check',
        questions: [
          {
            q: 'Following the plan, step 4 reads 3.30 V at the regulator output, and step 5 reads 2.1 V at the MCU supply pin. Where do you look next?',
            kind: 'circuit',
            choices: [
              {
                t: 'The path between them: trace, ferrite or joint',
                ok: true,
                why: `Both readings are good DC averages, and the voltage is lost somewhere between the two points. That narrows the fault to whatever sits on that path.`,
              },
              {
                t: 'The regulator, because a low rail at the chip means a weak source',
                why: `The regulator output measured correct. A weak regulator would show the low voltage at its own output as well.`,
              },
              {
                t: 'The firmware, since the chip has enough supply to start running',
                why: `2.1 V is far below a 3.3 V rail. The plan checks power before code because a chip on a bad supply may not run any instruction reliably.`,
              },
              {
                t: 'The meter, because two points on one rail cannot differ by 1.2 V',
                why: `Two points on one net differ whenever current flows through resistance between them. A large difference means something in that path has far more resistance than a trace should.`,
              },
            ],
          },
        ],
      },
      {
        t: 'refs',
        items: [
          {
            title: 'sigrok project (open-source test and measurement software)',
            url: 'https://github.com/sigrokproject/libsigrok',
            note: `Works with many multimeters that have a data interface, as well as logic analysers.`,
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A meter in DC volts mode reads 3.30 V on a rail. The board still browns out once a second. What can you conclude about the rail?',
        kind: 'circuit',
        choices: [
          {
            t: 'Its average is 3.30 V, and nothing about short dips',
            ok: true,
            why: `The meter averages over a large fraction of a second, so a droop shorter than a millisecond barely moves the reading. The number tells you about the average and nothing about brief dips.`,
          },
          {
            t: 'The rail is good, so the resets must come from firmware',
            why: `This treats an average as if it were a record of every instant. A dip that lasts microseconds can trip a brown-out detector and still leave the average unchanged.`,
          },
          {
            t: 'The meter is faulty, because a browning-out rail must read low',
            why: `For a brown-out, the rail only has to be low briefly. A meter that's working correctly still shows the long-term average, and that stays near nominal.`,
          },
        ],
      },
      {
        q: 'Why must the circuit be unpowered for a resistance or continuity measurement?',
        kind: 'concept',
        choices: [
          {
            t: 'The meter injects its own test current, and other sources in the circuit corrupt the result it computes',
            ok: true,
            why: `The meter works out resistance from its own known current and the voltage it sees. Any other source in the loop makes that calculation meaningless, and it may also drive current into parts.`,
          },
          {
            t: 'Resistors change value while current flows, so only an unpowered reading matches the marking',
            why: `Ordinary resistors stay essentially constant over their working range. The issue is what the meter assumes about where the voltage it measures came from.`,
          },
          {
            t: 'A powered circuit makes the continuity beep too quiet to hear, so a short is easy to miss',
            why: `The buzzer has nothing to do with the circuit you're testing. The limitation is in how the measurement itself is made.`,
          },
        ],
      },
      {
        q: 'You measure 4.1 kΩ across a 10 kΩ pull-up in circuit, power off. What is the most defensible conclusion?',
        kind: 'circuit',
        choices: [
          {
            t: 'Nothing is proven wrong: other paths are in parallel with it',
            ok: true,
            why: `You should expect an in-circuit reading to come out below the marked value. Only a reading well above it, or near zero, points at a fault.`,
          },
          {
            t: 'The resistor is damaged and its value has drifted down to 4.1 kΩ',
            why: `Resistors that fail usually go open or far out of range. And the meter can't isolate one part while other paths join the same two nets.`,
          },
          {
            t: 'A 4.7 kΩ resistor was fitted by mistake and reads slightly low',
            why: `That's possible, but this reading can't show it, because a correct 10 kΩ part with parallel paths gives the same kind of number. To find out, read the marking or lift a leg.`,
          },
        ],
      },
      {
        q: 'In diode mode, red probe on GND and black probe on an unpowered GPIO pin reads 0.58 V. The same test on the next pin reads 0.00 V. What does that suggest?',
        kind: 'circuit',
        choices: [
          {
            t: 'The second pin is shorted to ground',
            ok: true,
            why: `A healthy pin shows a diode drop from its protection structure. If the meter's test current produces zero volts, there's a direct low-resistance path to ground.`,
          },
          {
            t: 'The second pin is the healthy one, since no voltage is lost',
            why: `In this test, a diode drop is what an intact pin normally looks like. A zero reading means the meter's current isn't passing through a junction at all.`,
          },
          {
            t: 'The second pin is an output and the first an input',
            why: `With the chip unpowered, its direction registers don't exist in any meaningful sense. The test only sees the passive structures on the pad.`,
          },
        ],
      },
      {
        q: 'A dead board has correct rails. Which check comes next, and why?',
        kind: 'concept',
        choices: [
          {
            t: 'The reset pin: a processor held in reset executes nothing',
            ok: true,
            why: `The order is power, reset, clock, then code, because each one has to be right before the next can matter. Reset is also a five-second DC measurement.`,
          },
          {
            t: 'Reflash the firmware, because that is the most common cause',
            why: `If the chip is in reset or has no clock, flashing may fail or change nothing. Either way you'll have added an unknown without removing one.`,
          },
          {
            t: 'Replace the microcontroller, since correct rails are all a working chip needs',
            why: `This is the most expensive thing you could do and it tells you the least. Nothing you've measured so far points at the chip any more than at its reset or clock circuit.`,
          },
        ],
      },
      {
        q: 'Why does a current measurement on the lowest range that fits sometimes make a marginal board fail?',
        kind: 'circuit',
        choices: [
          {
            t: 'The low range uses a larger shunt, which drops more of the supply voltage',
            ok: true,
            why: `Burden voltage is the current times the shunt resistance. The sensitive ranges use bigger shunts, and they can take a tenth of a volt or more from the rail.`,
          },
          {
            t: 'The meter injects switching noise into the rail on its low ranges',
            why: `A shunt is a passive resistor, so it has nothing to switch. What it does to the rail is a steady voltage drop that scales with the current.`,
          },
          {
            t: 'Low ranges measure more slowly, so the board times out waiting',
            why: `How fast the meter takes readings doesn't affect the circuit. What affects it is the resistance the meter adds in series.`,
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 2
  {
    id: 'dbg-scope',
    title: 'The oscilloscope: seeing voltage against time',
    minutes: 45,
    summary: `How bandwidth, sample rate, probes, grounding and triggering shape what you see on a scope, and which faults only a scope can show you.`,
    skills: ['dbg-scope-setup'],
    blocks: [
      `## What an oscilloscope shows that other instruments cannot

The last lesson ended with a rail that read 3.30 V on a meter and still reset the chip. To catch a fault like that you need to see the voltage moment by moment, and that's what an **oscilloscope** does: it plots voltage against time.

It's the instrument for faults that live in the shape of an analog voltage over a few hundred microseconds. A multimeter averages that shape away, and a logic analyser reduces it to ones and zeros.

Here's an example. An ESP32 board that works on the bench can reset at random in the field, always near a Wi-Fi transmission. A multimeter reads 3.30 V on its rail. A logic analyser on the UART shows a clean boot log followed by another boot log. Neither instrument shows the cause.

Three families of fault look like this, and all of them are invisible to a meter and to a logic analyser:

- **Rail droop**: the supply sags briefly when the load steps up.
- **Slow edges**: a signal takes too long to cross the logic threshold. The typical case is an open-drain bus with too weak a pull-up.
- **Ringing and overshoot**: a fast edge on a long wire bounces above the supply and below ground.

A scope can show you all three, but it can also show you things that aren't there. Using one well is mostly a matter of knowing where it misleads you, so that's how the next part is organised.`,
      `## How the scope works, and where it misleads you

### Bandwidth: how fast a signal the scope can follow

The scope's input amplifier is a low-pass filter, meaning it passes slow signals and weakens fast ones. Its **bandwidth** is the frequency at which a sine wave is displayed at about 70 % of its true amplitude (−3 dB). It isn't the highest frequency you can usefully view, which is what many people take the number on the front panel to mean.

Why does that matter for digital signals? A square wave is made of a fundamental (a sine wave at the signal's own frequency) plus odd harmonics at multiples of it, and the harmonics are what make the edges sharp. If the scope filters out the harmonics, the edges go with them.

So to see the shape of a digital signal, you want a bandwidth of at least **five times** its fundamental frequency. A 100 MHz scope therefore shows a 20 MHz clock with honest edges, and shows a 100 MHz clock as a reduced sine wave.

For edges, the useful relation is

\`rise time ≈ 0.35 / bandwidth\`

Put 100 MHz into that and you find the scope has a rise time of its own, about 3.5 ns. That adds to whatever you measure. Rise times combine as the root of the sum of squares, so a real 2 ns edge is displayed as \`sqrt(2² + 3.5²) ≈ 4.0 ns\`. At that point most of what you're measuring is the scope.

### Sample rate and memory

A digital scope doesn't draw the signal continuously. It samples the filtered signal and rebuilds the picture from the samples. For that to work, the sample rate should be several times the bandwidth, commonly 2.5× to 5× or more.

Sampling too slowly causes **aliasing**: a fast signal appears on screen as a slower one that isn't there.

The catch is that the sample rate you get depends on the timebase, because the scope has a fixed amount of memory to spread across the time on screen:

\`sample rate = memory depth / time on screen\`

With 1,000,000 points of memory and 100 ms on screen, you're sampling at 10 MS/s, whatever the front panel says the maximum is. Check the sample-rate readout every time you change the timebase.

### Probes: ×1 and ×10

A probe is part of the circuit you're measuring. When you touch it to a node, you add its resistance and its capacitance to that node, and the two probe settings add very different amounts.

| | ×1 | ×10 |
|---|---|---|
| Resistance seen by the circuit | about 1 MΩ | about 10 MΩ |
| Capacitance seen by the circuit | roughly 50 to 100 pF or more (the whole cable) | roughly 10 to 15 pF |
| Usable bandwidth | a few MHz | the probe's rated bandwidth |
| Signal at the scope | full size | one tenth (the scope scales the display) |

The ×1 setting hangs the cable's capacitance directly on your node. That's enough to slow an I2C edge visibly, or to stop a crystal oscillator.

The ×10 setting puts a 9 MΩ resistor, with a small compensating capacitor, in series with the signal. That reduces the loading tenfold, and the price is that the signal reaching the scope is a tenth of the size. **Use ×10 for nearly everything.** Use ×1 only for small, slow signals such as millivolts of ripple on a rail.

Two settings have to agree: the switch on the probe and the attenuation setting of the scope channel. If they disagree, every voltage you read is wrong by a factor of ten.

A ×10 probe must also be **compensated** to the scope's input, which means adjusting it so that it divides by ten equally at all frequencies. Clip it to the scope's calibration square-wave terminal and turn the trimmer in the probe until the tops of the square wave are flat. Rounded corners mean it's under-compensated, and peaked corners mean it's over-compensated.

### The ground lead

The 15 cm ground lead with the crocodile clip is an inductor. Together with the probe's input capacitance it forms a resonant circuit, and a fast edge makes it ring at tens to hundreds of MHz. That ringing appears on screen and is **not on your board**.

For anything fast, take the clip lead off and use the short ground spring that fits over the probe tip, touching a ground point right next to the signal.`,
      {
        t: 'callout',
        kind: 'warn',
        title: 'The scope ground is mains earth',
        md: `On a mains-powered bench scope, the probe ground clips are connected to each other and to the protective earth of the wall socket. So the clip isn't a free-floating reference. If you clip one to any node that isn't ground, you short that node to earth through the scope. On a USB-powered board this usually means shorting a rail through your computer's ground.\n\nClip ground only to the circuit's ground. To measure across a part that has neither end at ground, use two channels and the scope's subtract function, or a differential probe. Never work on mains-referenced circuits with ordinary probes.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Your scope has 1,000,000 points of memory. You widen the timebase until 100 ms is on screen, to see a whole start-up. About how many samples land on a 2 µs glitch?',
            kind: 'concept',
            choices: [
              {
                t: 'About 20',
                ok: true,
                why: `1,000,000 / 0.1 s = 10 MS/s, one sample every 100 ns, so 2 µs holds about 20 samples. That's enough to see the glitch, though not to measure its edges.`,
              },
              {
                t: 'About 2,000, at the maximum sample rate on the label',
                why: `The label rate is only reached at short timebases. With the memory spread over 100 ms, the rate falls to what the memory depth allows.`,
              },
              {
                t: 'None, because a 2 µs event is lost in a 100 ms window',
                why: `Whether a short event is caught depends on the spacing between samples. Work out the rate the memory gives you over this window and compare its sample period with 2 µs.`,
              },
              {
                t: 'About 200',
                why: `That would need 100 MS/s. Divide the memory depth by the time on screen to find the rate you really have.`,
              },
            ],
          },
          {
            q: 'On a USB-powered board, you clip a probe ground to the 3V3 rail so that you can look across a part that sits between 3V3 and a signal. What happens when the clip touches?',
            kind: 'circuit',
            choices: [
              {
                t: 'The rail is shorted to ground through the scope and the PC',
                ok: true,
                why: `The clip is tied to mains earth, and the board's ground is tied to the PC's through the USB cable. The rail then has a low-resistance path back to its own ground through your bench.`,
              },
              {
                t: 'Nothing, because the ×10 probe presents a high resistance',
                why: `The ×10 resistance is in the signal path at the probe tip. The ground clip has no resistance in it and goes straight to the scope's chassis.`,
              },
              {
                t: 'The scope shows the voltage across the part, offset by 3.3 V',
                why: `That would be true of an instrument whose inputs float. A bench scope's ground clips are earthed, so the clip forces the node it touches to earth instead of measuring from it.`,
              },
              {
                t: `Little harm, because the board's rail is current-limited`,
                why: `The current runs through the board's regulator, its ground, the USB cable and the PC's ground, and nothing in that path is guaranteed to limit it.`,
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Choosing a scope bandwidth to measure a 5 ns edge',
        problem: `You need to confirm that a signal's rise time is about 5 ns, and you want the displayed rise time to be within 5 % of the real one (5.25 ns or less). The bench has a 100 MHz scope. Is it good enough, and if not, what bandwidth would be?`,
        steps: [
          {
            ask: 'What rise time does the 100 MHz scope add?',
            md: `rise time ≈ 0.35 / bandwidth = 0.35 / 100 MHz = 3.5 ns.`,
          },
          {
            ask: 'What will it display for a real 5 ns edge?',
            md: `Rise times combine as the root of the sum of squares: sqrt(5² + 3.5²) = sqrt(37.25) ≈ 6.1 ns. That's about 22 % slower than the real edge, so the 100 MHz scope fails the 5 % requirement.`,
          },
          {
            ask: 'What scope rise time keeps the display at 5.25 ns or less?',
            md: `Solve sqrt(5² + t²) ≤ 5.25 for t: t ≤ sqrt(5.25² − 5²) = sqrt(2.5625) ≈ 1.6 ns.`,
          },
          {
            ask: 'What bandwidth gives that rise time?',
            md: `bandwidth ≈ 0.35 / 1.6 ns ≈ 219 MHz. You need a scope of at least about 220 MHz, and a ×10 probe rated for at least that, because the probe's bandwidth limits the measurement too.`,
          },
        ],
        takeaway: `For a reading within about 5 %, the instrument's own rise time has to be roughly a third of the edge you're measuring or less. Work out what the scope will display before you trust a rise-time reading, and before you change a board to fix an edge that only looked slow.`,
      },
      `### Triggering: telling the scope when to capture

Without a trigger, the scope starts each sweep at a random moment, and a repeating signal smears across the screen because every sweep catches it at a different point. The **trigger** fixes that. It defines the event that pins time zero, so every capture lines up on the same event.

- **Edge trigger** fires when a channel crosses a level in a chosen direction. It's the default and covers most work. Set the level in the middle of the signal's swing.
- **Auto mode** sweeps even if no trigger arrives, so you always see something. **Normal mode** waits for the trigger and keeps the last capture on screen. **Single** captures once and stops.
- **Pulse-width, runt and timeout triggers** fire on abnormal events: a pulse shorter than expected, an edge that never reaches the high level, a line that stays low too long.

For a rare event, the recipe has three parts. Use Normal or Single mode. Choose a trigger condition that only the fault satisfies. And place the trigger point mid-screen, so you see what happened **before** the fault as well as after it.

### AC coupling: zooming in on small variations

Suppose you want to look at 50 mV of ripple riding on 3.3 V. At a scale that fits 3.3 V on screen, 50 mV is too small to see. Switch the channel to **AC coupling**: a series capacitor removes the DC level, so you can zoom in on the variation alone.

Switch back to DC coupling afterwards, or every logic signal will appear centred on zero.`,
      {
        t: 'figure',
        caption: `An illustrative rail-droop capture: the falling-edge trigger at 3.0 V fixes time zero at mid-screen, so the screen holds what led up to the dip as well as what followed it.`,
        svg: `<svg viewBox="0 0 640 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><rect x="60" y="34" width="520" height="170" rx="4" fill="var(--surface)" stroke="var(--line)"/><line x1="320" y1="34" x2="320" y2="204" stroke="var(--copper)" stroke-width="1.5" stroke-dasharray="5 4"/><text x="320" y="24" text-anchor="middle" fill="currentColor">trigger point (time zero)</text><line x1="60" y1="100" x2="580" y2="100" stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="572" y="94" text-anchor="end" fill="currentColor">trigger level 3.0 V</text><path d="M60 70 H306 C314 70 318 150 334 150 C352 150 370 72 400 70 H580" fill="none" stroke="var(--sig1)" stroke-width="2.5"/><text x="52" y="75" text-anchor="end" fill="currentColor">3.3 V</text><text x="185" y="185" text-anchor="middle" fill="currentColor">pre-trigger: the lead-up</text><text x="455" y="185" text-anchor="middle" fill="currentColor">post-trigger: what followed</text><text x="320" y="230" text-anchor="middle" fill="var(--muted)">time on screen</text></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You set an edge trigger at 4.0 V on a signal that swings from 0 to 3.3 V, and choose Normal mode. What does the screen show?',
            kind: 'concept',
            choices: [
              {
                t: 'No new capture: it keeps whatever it last held',
                ok: true,
                why: `The signal never reaches 4.0 V, so the trigger condition is never met. Normal mode waits for it, so the display doesn't update.`,
              },
              {
                t: 'The signal, smeared, as with no trigger at all',
                why: `Smearing is what free-running sweeps look like. Normal mode doesn't sweep on its own, so there's nothing new to smear.`,
              },
              {
                t: `A stable picture, triggered at the signal's highest point`,
                why: `A trigger fires when the signal crosses the set level. A level above the whole swing is never crossed, whatever the signal's peak.`,
              },
              {
                t: 'A clipped picture, with the trace flat at 4.0 V',
                why: `The trigger level decides when a capture starts. It has no effect on how the voltage is drawn.`,
              },
            ],
          },
        ],
      },
      `## Three measurements you'll make on real hardware

**Rail droop.** Probe at the microcontroller's decoupling capacitor with the ground spring. Use DC coupling and Normal mode, and trigger on a *falling* edge of the rail itself at a level slightly below nominal (say 3.1 V for a 3.3 V rail). A healthy rail never crosses that level, so if the scope triggers, you've caught a droop and can read its depth and duration. Compare the depth with the brown-out threshold in the chip's datasheet.

**Slow I2C edges.** An I2C line is pulled high only by a resistor, so its rising edge is an RC charge curve with \`τ = R × C\`, where C is the total bus capacitance. The I2C specification (NXP UM10204) measures rise time between 30 % and 70 % of the supply, which for an RC curve is \`0.847 × R × C\`. It limits that rise time to 1000 ns in standard mode (100 kHz) and 300 ns in fast mode (400 kHz).

**Clock and reset.** A scope shows whether a crystal is oscillating, at what amplitude, and how long it takes to start. Probe the oscillator *output* pin with a ×10 probe. Even then, the probe's capacitance shifts the frequency slightly and can stop a marginal oscillator.`,
      {
        t: 'check',
        questions: [
          {
            q: 'You touch a ×10 probe to a crystal oscillator pin and the board stops responding. When you lift the probe away, it recovers. What does that tell you?',
            kind: 'circuit',
            choices: [
              {
                t: `The probe's load stopped an oscillator with little margin`,
                ok: true,
                why: `Even a ×10 probe adds around 10 to 15 pF, and an oscillator with little margin stops under that load. The measurement changed the circuit, and the small margin is itself worth looking into.`,
              },
              {
                t: 'The probe tip shorted the oscillator pin to ground',
                why: `A ×10 probe tip presents about 10 MΩ to the pin, which is far from a short. What it adds that matters here is a small load of a different kind.`,
              },
              {
                t: 'The crystal is faulty and needs to be replaced',
                why: `A faulty crystal would fail without the probe as well. This one runs whenever it's left alone, so the change came from the measurement.`,
              },
              {
                t: 'The probe and channel attenuation settings disagree',
                why: `A mismatch between probe and channel settings scales the displayed voltage by ten. It changes nothing on the board, because the channel setting is only arithmetic in the scope.`,
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: probing a powered board',
        md: `Attach the ground clip, or fit the ground spring, with the board unpowered where you can, and only ever to the circuit's ground. Then switch on and touch only the probe tip to the signal.\n\nA probe tip that slips on a fine-pitch package can short two neighbouring pins, and a ground spring that lands on the wrong pad shorts that pad to earth through the scope. Probe at test points, resistor ends and capacitor pads instead of between chip legs, and use a hook tip on any point you'll watch for a while.\n\nExpect the probe to change sensitive nodes. If a crystal stops or a bus starts failing when you touch it, lift the probe first, and think before you fit a fix for a fault the measurement caused.`,
      },
      `## Worked example: is this pull-up strong enough?

Let's use those I2C numbers on a real question. A bus has 10 kΩ pull-ups, and you estimate 200 pF of total capacitance (several devices and a 30 cm cable). The firmware runs I2C at 400 kHz. Will the edges be fast enough?

Work it out in three steps:

- First the time constant: \`τ = 10 kΩ × 200 pF = 2.0 µs\`
- Then the rise time from 30 %→70 %: \`0.847 × 2.0 µs ≈ 1.7 µs\` = 1700 ns
- Compare with the fast-mode limit of 300 ns. The edge is more than five times too slow.

To see how bad that is, note that at 400 kHz the whole clock period is 2.5 µs. The line barely reaches the high threshold before it's pulled low again. A logic analyser would show bits that are sometimes right and sometimes not, with no clue why. The scope shows shark-fin edges at a glance.

Now size a resistor that works. To meet 300 ns you need \`R ≤ 300 ns / (0.847 × 200 pF) ≈ 1.77 kΩ\`, so a 1.5 kΩ pull-up would do it on rise time.

There's a limit in the other direction too. A smaller pull-up means more current when a device pulls the line low, and the pull-up must not demand more sink current than the devices guarantee (3 mA for standard and fast mode in UM10204). At 3.3 V that gives a minimum of roughly \`(3.3 − 0.4) / 3 mA ≈ 970 Ω\`. So 1.5 kΩ sits inside the window between the two limits.`,
      {
        t: 'worked',
        title: 'How much does the probe slow the edge it measures?',
        problem: `A 100 kHz I2C bus has 4.7 kΩ pull-ups and about 100 pF of bus capacitance. You want to measure SDA's rise time. In this example a ×1 probe adds 80 pF and a ×10 probe adds 12 pF, both inside the ranges in the probe table. What rise time does each setup show, and which reading can you use?`,
        steps: [
          {
            ask: 'What is the rise time with no probe attached?',
            md: `0.847 × 4.7 kΩ × 100 pF ≈ 398 ns. That's inside the 1000 ns standard-mode limit.`,
          },
          {
            ask: 'What does the ×1 probe turn it into?',
            md: `The probe's capacitance adds to the bus: 100 + 80 = 180 pF. 0.847 × 4.7 kΩ × 180 pF ≈ 717 ns, about 80 % slower than the bus really is.`,
          },
          {
            ask: 'And with the ×10 probe?',
            md: `100 + 12 = 112 pF. 0.847 × 4.7 kΩ × 112 pF ≈ 446 ns, about 12 % slower than the real bus.`,
          },
          {
            md: `Use the ×10 reading, and remember that the true edge is a little faster than it shows. Had you used ×1 on a bus whose real rise time sat near a limit, you could have replaced pull-ups on a board that was fine.`,
          },
        ],
        takeaway: `The probe becomes part of the node you measure. Add its capacitance to the circuit before you compare a measured edge with a limit, and choose ×10 so that the correction is small.`,
      },
      {
        t: 'predict',
        q: 'You probe a 3.3 V, 10 MHz clock with a ×10 probe and the long ground clip. The screen shows each edge overshooting to 4.4 V and ringing for 20 ns. You swap the clip for the short ground spring and probe the same point. What do you expect?',
        choices: [
          {
            t: 'The same picture, because the signal has not changed',
            why: `The signal on the board is the same, but the picture on screen is the signal plus the response of the probe circuit, and you've changed that circuit.`,
          },
          {
            t: 'Much less overshoot and ringing',
            ok: true,
            why: `Most of the ringing came from the ground lead's inductance resonating with the probe capacitance. A shorter return path raises that resonance in frequency and reduces its amplitude.`,
          },
          {
            t: 'More ringing, because the spring is a worse ground',
            why: `A shorter conductor has less inductance, not more. With less inductance in the return path, the probe follows the edge more faithfully.`,
          },
        ],
        reveal: `This swap is a test you can use any time you see ringing. If the overshoot shrinks when you shorten the ground, it was a measurement artefact. If it stays, it's really on the board, and the usual fix is a small series resistor (tens of ohms) at the driver to damp the trace.\n\nAlways make this check before "fixing" ringing you saw with a long ground lead.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Trusting the maximum sample rate on the label',
        md: `A scope advertised at 1 GS/s only samples that fast at short timebases. Remember that sample rate is memory depth divided by time on screen. Zoom out to capture a whole 200 ms boot sequence and the sample rate may fall to a few MS/s. A 2 µs glitch then gets two or three samples, or none.\n\nIf you need both a long window and fine detail, do it in two passes. Capture the long window to find *when* the event happens, then trigger on the event itself at a fast timebase.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Scope or logic analyser?',
        md: `Start from the kind of question you're asking.\n\n- "Is the *voltage* right?" (levels, edges, noise, droop, ringing, an oscillator) → **scope**. A logic analyser reduces every sample to 0 or 1, which hides exactly these.\n- "Are the *bits* right?" (protocol content, ordering across many lines, long captures) → **logic analyser**. A two- or four-channel scope runs out of channels and memory.\n\nThe two also work together. When a logic analyser shows data that's intermittently wrong with no pattern, look at one of those lines with a scope before you blame the firmware.`,
      },
      {
        t: 'exercise',
        prompt: `Your scope has 10,000,000 points of memory. You want to capture a complete 50 ms power-up sequence in one shot. What sample rate will the scope use? Answer in MS/s (million samples per second).`,
        hints: [
          `The scope spreads its memory across the time you capture: sample rate = memory depth / time captured.`,
          `That's 10,000,000 points spread over 0.050 s.`,
        ],
        answer: { type: 'number', value: 200, tol: 1, unit: 'MS/s' },
        solution: `10,000,000 / 0.050 s = 200,000,000 samples per second = **200 MS/s**, which is one sample every 5 ns.\n\nThat's enough to resolve events down to a few tens of nanoseconds across the whole 50 ms. Memory depth is what makes it possible. With only 10,000 points, the same window would give 200 kS/s, one sample every 5 µs, and a 1 µs glitch would usually be missed.`,
      },
      `## Putting it together: catching the random reset

Go back to the example from the start of the lesson, the ESP32 board that resets near Wi-Fi transmissions. You now have everything you need to design a measurement for it. The point of the design is to test one hypothesis, so each setting below is chosen with that hypothesis in mind.

1. **Hypothesis**: the 3V3 rail droops below the brown-out threshold when the radio's power amplifier turns on.
2. **Probe**: ×10, ground spring, at the module's supply pin or nearest capacitor. Not at the regulator.
3. **Coupling and scale**: DC coupling, 500 mV/div, so both 3.3 V and a dip toward 2.5 V are on screen.
4. **Trigger**: falling edge on that channel at about 3.0 V, Normal mode, trigger point at mid-screen.
5. **Timebase**: start at 200 µs/div.
6. **Prediction**: if the hypothesis is right, the scope triggers when the board resets and shows a dip lasting tens to hundreds of microseconds. If it never triggers while the board keeps resetting, the hypothesis is wrong, and you've saved yourself from adding capacitors that wouldn't have helped.

If the dip is there, the cure is a supply question: more bulk capacitance close to the module, a regulator that can respond to the load step, or thicker or shorter supply traces. Espressif's hardware design guidelines for each module state the supply current capability to design for.

After the change, repeat the same capture. The trigger should no longer fire.`,
      {
        t: 'refs',
        items: [
          {
            title: 'NXP UM10204, I2C-bus specification and user manual',
            url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
            note: `Where the rise-time limits and pull-up sizing come from. URL not load-tested from this project.`,
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A 50 MHz oscilloscope displays a 50 MHz, 3.3 V square-wave clock. What will it look like?',
        kind: 'concept',
        choices: [
          {
            t: 'Roughly a sine wave of reduced amplitude',
            ok: true,
            why: `The harmonics that make the edges square lie far above the bandwidth, so they're filtered out. Even the fundamental is attenuated to about 70 %.`,
          },
          {
            t: 'A clean square wave, because 50 MHz is within the rating',
            why: `The rating is the −3 dB point for a sine wave. To keep its shape, a square wave needs a bandwidth of several times its fundamental frequency.`,
          },
          {
            t: 'Nothing, because signals at the bandwidth limit are filtered out',
            why: `The filter rolls off gradually, with no sharp cut-off. At the rated bandwidth the fundamental still gets through at roughly 70 % amplitude.`,
          },
        ],
      },
      {
        q: 'Why does switching a probe from ×1 to ×10 usually make the displayed edges of an I2C line sharper?',
        kind: 'circuit',
        choices: [
          {
            t: 'The ×10 probe loads the bus with much less capacitance',
            ok: true,
            why: `In ×1 the cable capacitance is added directly to the bus, which slows the edge you're looking at. In ×10 the circuit sees only around a tenth of it.`,
          },
          {
            t: 'The ×10 probe amplifies the signal tenfold, which steepens the edges',
            why: `It does the opposite: it divides the signal by ten, and the scope rescales the display. Gain has nothing to do with the sharper edges.`,
          },
          {
            t: 'The scope applies digital sharpening in ×10 mode',
            why: `The scope's setting only multiplies the numbers on the display. The edge shape changes because of a physical change in what the probe does to the node.`,
          },
        ],
      },
      {
        q: 'You see 1.2 V of ringing on a clock edge. Which check distinguishes a real signal-integrity problem from a probing artefact?',
        kind: 'circuit',
        choices: [
          {
            t: 'Repeat with a short ground spring and see whether it changes',
            ok: true,
            why: `If the ringing depends on the length of the ground lead, the probe loop is making it. If it persists with a short ground, it belongs to the board.`,
          },
          {
            t: 'Increase the vertical scale so the ringing is smaller on screen',
            why: `That changes how large the ringing is drawn. It doesn't change whether it exists or tell you where it comes from.`,
          },
          {
            t: 'Switch the channel to AC coupling and see whether it goes away',
            why: `AC coupling removes the DC level. It doesn't affect high-frequency ringing, and it doesn't tell you where the ringing comes from.`,
          },
        ],
      },
      {
        q: 'A fault happens about once a minute and lasts 50 µs. Which setup gives the best chance of seeing its cause?',
        kind: 'concept',
        choices: [
          {
            t: 'Normal mode, a trigger only the fault meets, trigger point at mid-screen',
            ok: true,
            why: `Each part does a job. Normal mode holds the capture on screen, a specific trigger ignores the healthy traffic, and the pre-trigger memory shows you what led up to the event.`,
          },
          {
            t: 'Auto mode at a slow timebase, watching the screen for the event',
            why: `Auto mode redraws continuously. At a slow timebase a 50 µs event is one pixel, shown for one sweep and then overwritten.`,
          },
          {
            t: 'Trigger point at the left edge so the whole screen shows what follows',
            why: `The cause of a fault comes before the fault. With no pre-trigger time on screen, you capture only the consequences.`,
          },
        ],
      },
      {
        q: 'A probe is switched to ×10 but the scope channel is set to ×1. You measure a 3.3 V rail. What does the scope display?',
        kind: 'circuit',
        choices: [
          {
            t: 'About 0.33 V',
            ok: true,
            why: `The probe divides the signal by ten. The scope has been told there's no division, so it doesn't multiply back.`,
          },
          {
            t: 'About 33 V',
            why: `You'd get that from the opposite mismatch, a ×1 probe with the channel set to ×10.`,
          },
          {
            t: '3.3 V, because modern probes report their setting',
            why: `Some probes have a sense pin, but many don't, and a manual switch isn't reported to the scope. You have to check the two settings by hand.`,
          },
        ],
      },
      {
        q: 'Which symptom most strongly calls for a scope and not a logic analyser?',
        kind: 'concept',
        choices: [
          {
            t: 'SPI data is corrupted only on boards with a longer sensor cable',
            ok: true,
            why: `When a fault depends on cable length, it points at edges, reflections or loading. Those are analog properties, and a 1-bit sampler can't show them.`,
          },
          {
            t: 'You need to see which of eight chip-select lines goes low first',
            why: `That's a question about ordering across many digital lines, which is what a multi-channel logic analyser is for.`,
          },
          {
            t: 'You want to read 4,000 bytes of UART log from a boot',
            why: `That's a long protocol capture. A logic analyser with a UART decoder handles it, and so does a plain serial adapter.`,
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 3
  {
    id: 'dbg-logic-analyser',
    title: 'Logic analysers and protocol decoding',
    minutes: 40,
    summary: `How to choose channels, sample rate, threshold and trigger for a capture, and how to decode it with sigrok and PulseView.`,
    skills: ['dbg-la-capture'],
    blocks: [
      `## What a logic analyser is for

The scope answered "is the voltage right?". The other question you'll keep asking is "are the bits right?", and for that you want a different instrument. A **logic analyser** records many digital signals at once as ones and zeros, and decodes the protocols they carry. It gives up all information about voltage, and in exchange you get many channels, long captures and automatic decoding.

It's the instrument for faults in bus traffic. Here's an example. A microcontroller talks to a flash chip over SPI and to a sensor over I2C, and once in a few hundred transactions the sensor value is nonsense.

To find the bad transaction, you need to see chip select, clock, both data lines, SDA and SCL at the same moment, for long enough to catch it, with the bytes decoded. That's six channels and several seconds. A scope has two or four channels and decodes awkwardly.`,
      `## How a logic analyser works, and how to set one up

### What it records

Each channel has a **comparator**, a circuit that compares its input with a fixed reference voltage called the **threshold**. At every sample instant it records one bit: is the input above the threshold or below it? Everything else about the signal is thrown away. A 3.3 V square wave, a 5 V square wave and a horribly ringing edge all become the same row of ones and zeros.

That's both the instrument's strength and its blind spot. In the capture every edge is drawn perfectly vertical, because the instrument has no way to draw anything else. A vertical edge on the screen tells you nothing about the real edge.

### Sample rate against bit rate

A logic analyser samples on its own clock, which has nothing to do with your signal. So an edge that happens between two samples only shows up at the next one, and it's recorded up to one sample period late. To place edges well enough to decode, you need enough samples that this error is small compared with a bit:

- **Asynchronous signals (UART)**: at least **4 samples per bit**, and 8 to 10 is comfortable. At 115200 baud a bit lasts 8.68 µs, so 1 MS/s gives 8.7 samples per bit.
- **Clocked buses (SPI, I2C)**: at least **4 times the clock frequency**, so that both halves of the clock are seen and data is sampled near the right edge. An 8 MHz SPI bus needs 32 MS/s or more.

What happens if the sample rate is too low? The decoder still produces output. It produces *wrong* bytes and framing errors, which look exactly like a firmware bug.

### How long you can capture

Inexpensive analysers stream their samples to the computer over USB. Capture length is then limited by the PC's memory and the USB link, and the maximum rate falls as you enable more channels. Analysers with on-board memory capture faster, but only for a fixed depth.

Either way, \`capture time = samples / sample rate\`. So the way to get a long capture is to lower the rate to the minimum that still decodes reliably.

### Thresholds

Many low-cost analysers have a fixed threshold somewhere around 1.4 to 1.5 V, with 5 V-tolerant inputs. That reads 3.3 V and 5 V logic correctly.

It's marginal or wrong for 1.8 V logic, where a "high" is only 1.8 V and the noise margins shrink, and it's useless for 1.2 V. For low-voltage buses you need an analyser with an adjustable threshold. Check your analyser's documentation for its threshold and maximum input voltage before you connect it.

### Triggers and pre-trigger

As on a scope, a trigger marks the interesting instant. It can be a falling edge on chip select, a pattern across several lines, or (in software) a decoded value. A **pre-trigger** buffer keeps the samples from before the trigger, so you can see what led up to it.

For a rare fault there's a simple and robust approach: have the firmware raise a spare GPIO when it detects the bad value, and trigger on that pin.

### Protocol decoders

A **decoder** is software that turns edges into meaning. You tell it which channel is which, and you give it the parameters the wires don't carry. For UART that's baud rate, parity and bit order. For SPI it's clock polarity and phase. For I2C it's nothing, because I2C is self-describing.

Decoders can be **stacked**, with one feeding the next: an I2C decoder feeds an EEPROM decoder, or an SPI decoder feeds a flash-command decoder.`,
      {
        t: 'figure',
        caption: `Illustrative: a slow, ringing edge on the wire and the row of bits the comparator records from it. The capture shows a perfectly vertical edge where the input crossed the threshold, whatever the real edge looked like.`,
        svg: `<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><text x="20" y="30" fill="currentColor">on the wire</text><path d="M80 120 H200 C250 120 275 62 320 52 C334 49 344 60 356 57 C368 54 378 55 620 55" fill="none" stroke="var(--sig1)" stroke-width="2.5"/><line x1="80" y1="95" x2="620" y2="95" stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="620" y="88" text-anchor="end" fill="currentColor">threshold, about 1.4 V</text><line x1="262" y1="95" x2="262" y2="195" stroke="var(--muted)" stroke-dasharray="3 3"/><text x="280" y="150" fill="currentColor">drawn vertical, whatever its real shape</text><text x="20" y="172" fill="currentColor">what the analyser records</text><path d="M80 235 H262 V195 H620" fill="none" stroke="var(--sig2)" stroke-width="2.5"/><text x="170" y="226" text-anchor="middle" fill="currentColor">0</text><text x="440" y="186" text-anchor="middle" fill="currentColor">1</text></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: `You want to capture a 400 kHz I2C bus. Which is the lowest sample rate that meets this lesson's rule for clocked buses?`,
            kind: 'concept',
            choices: [
              {
                t: '1.6 MS/s',
                ok: true,
                why: `Four times the 400 kHz clock is 1.6 MS/s, so every clock period gets at least four samples and both halves of the clock are seen.`,
              },
              {
                t: '400 kS/s',
                why: `That's one sample per clock period. A whole high or low phase of the clock can fall between two samples, so the decoder misses edges.`,
              },
              {
                t: '800 kS/s',
                why: `Two samples per period can land one in each half of the clock, but a little drift puts both in the same half, and data near an edge becomes a guess.`,
              },
              {
                t: '4 MS/s',
                why: `That rate works and gives you margin. The question asks for the minimum, though, and a lower rate already meets the rule.`,
              },
            ],
          },
          {
            q: 'You capture a 2 MHz SPI bus at 8 MS/s. By how much can the analyser record an edge later than it really happened?',
            kind: 'concept',
            choices: [
              {
                t: 'Up to 125 ns, a quarter of a clock period',
                ok: true,
                why: `An edge only shows up at the next sample, so it can be late by up to one sample period: 1 / 8 MS/s = 125 ns. The clock period is 500 ns, so that's a quarter of it, which is why four samples per period is the minimum.`,
              },
              {
                t: 'Up to 500 ns, one full clock period',
                why: `That's the clock period itself. The recording error depends on the spacing of the analyser's own samples, which is set by its sample rate.`,
              },
              {
                t: 'Not at all, since the analyser locks to the SPI clock',
                why: `The analyser samples on its own clock, which knows nothing about your signal. Every edge is placed on the analyser's sample grid.`,
              },
              {
                t: 'Up to 62.5 ns, half a sample period',
                why: `Rounding to the nearest sample would give half a period. An edge is only seen at the first sample after it, so the error runs up to a whole sample period.`,
              },
            ],
          },
        ],
      },
      `## On real hardware: sigrok and PulseView

**sigrok** is an open-source signal-analysis suite. **PulseView** is its graphical front end and **sigrok-cli** is its command line. It supports many analysers, including the common 8-channel, 24 MS/s USB devices built on the Cypress FX2 chip, through the open \`fx2lafw\` firmware.

A typical PulseView session goes like this:

1. Connect the analyser's **ground** to the target's ground. Then connect the signal channels.
2. Select the device, the channels, the sample rate and the number of samples.
3. Add a decoder, assign channels to its inputs and set its parameters.
4. Set a trigger on a channel if you want one, and run.
5. Zoom in on a suspicious byte and use the cursors to measure timing.

You can make the same capture from the command line, which is useful in test scripts:`,
      {
        t: 'code',
        lang: 'sh',
        status: 'reviewed',
        caption:
          'sigrok-cli capturing two seconds of a 115200-baud UART on channel D0 and printing the decoded bytes. This was written against the sigrok-cli manual and not run against an analyser here, so check the option spelling with `sigrok-cli --help` for your version.',
        code: String.raw`# List the analysers sigrok can see
sigrok-cli --scan

# 1 MS/s for 2 s on channel D0, decoded as UART, annotations printed as text
sigrok-cli -d fx2lafw --config samplerate=1m --time 2s --channels D0 \
           -P uart:rx=D0:baudrate=115200 -A uart=rx-data

# Save a raw capture for PulseView instead
sigrok-cli -d fx2lafw --config samplerate=1m --time 2s -o boot.sr`,
        explain: [
          {
            lines: '2',
            md: 'This scans USB for supported hardware and prints the driver name you then pass to `-d`.',
          },
          {
            lines: '5-6',
            md: '`samplerate=1m` gives 8.7 samples per bit at 115200 baud, which is in the comfortable range. `-P` attaches a protocol decoder and maps its `rx` input to channel D0. `-A` selects which annotation rows to print.',
          },
          {
            lines: '9',
            md: 'A `.sr` file holds the raw samples. That means you can try different decoders and baud rates later without capturing again.',
          },
        ],
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: clipping an analyser onto a board',
        md: `Before the first clip goes on, compare the highest voltage on every net you'll touch with the maximum input voltage in the analyser's documentation. A channel clipped to a higher-voltage net by mistake can damage the analyser's input, and a grabber that slips and bridges two pins can damage the board.\n\nAttach the grabbers with the target unpowered, ground first, and check by eye that no two hooks touch each other or a neighbouring pin. Keep unused leads away from the board so a loose one can't fall across a rail. Then power up.\n\nAn analyser channel only listens, but its ground lead joins the target's ground to your PC's. If the target is powered from anything other than a low-voltage supply you understand, find out where its ground sits before you connect that lead.`,
      },
      `## Worked example: choosing the settings for an SPI capture

Let's pick settings for a real capture. You want to record the SPI traffic between an MCU and a flash chip during boot. The firmware clocks SPI at 2 MHz, and the boot takes about 300 ms. Your analyser does 24 MS/s on up to 8 channels.

Take the decisions one at a time:

- **Sample rate.** The minimum is 4 × 2 MHz = 8 MS/s. Choose 12 or 16 MS/s for margin.
- **Channels.** CS, SCLK, MOSI and MISO, so 4.
- **Samples.** 0.3 s × 16 MS/s = 4.8 million. Capture 0.5 s, which is 8 million samples, to be safe.
- **Trigger.** A falling edge on CS, so the capture starts at the first transaction and doesn't record idle time.
- **Decoder.** SPI with the mode the flash chip uses (most SPI flash accepts modes 0 and 3), then stack a flash-command decoder on top.

Now suppose the firmware later raises the SPI clock to 20 MHz. This analyser can no longer capture it, because 4 × 20 MHz = 80 MS/s and it tops out at 24. You have two options: slow the bus down for debugging, which is a legitimate technique, or use a faster instrument.`,
      {
        t: 'worked',
        title: 'Settings for a 20-second boot log at 9600 baud',
        problem: `A board you own prints its boot log at 9600 baud on one UART line, and the log lasts about 20 s. Your analyser streams to the PC. Choose a sample rate and a capture length so the decode is reliable and the capture stays a manageable size.`,
        steps: [
          {
            ask: 'How long is one bit?',
            md: `1 / 9600 ≈ 104.2 µs.`,
          },
          {
            ask: 'What is the minimum sample rate, and what would you choose?',
            md: `Four samples per bit is 4 × 9600 = 38.4 kS/s. The comfortable range is 8 to 10 samples per bit, so choose 100 kS/s: a sample every 10 µs, which is 104.2 / 10 ≈ 10.4 samples per bit.`,
          },
          {
            ask: 'How many samples does the capture need?',
            md: `20 s × 100 kS/s = 2,000,000 samples on one channel. Capture 30 s, which is 3,000,000 samples, so that the end of the log isn't cut off.`,
          },
          {
            ask: `What would capturing at the analyser's top rate of 24 MS/s cost?`,
            md: `30 s × 24 MS/s = 720,000,000 samples per channel, with no improvement in the decode. A rate above what the decode needs only uses up memory and USB bandwidth.`,
          },
          {
            md: `Trigger on the first falling edge of the line, which is the first start bit, so the capture begins with the log instead of idle time.`,
          },
        ],
        takeaway: `Start from the bit time, pick 8 to 10 samples per bit, then size the capture from that rate. The lowest rate that decodes reliably gives you the longest capture.`,
      },
      {
        t: 'worked',
        title: 'Planning a capture of two buses for a rare bad reading',
        problem: `Back to the example at the start of the lesson: an MCU talks to a flash chip over SPI and to a sensor over I2C, and about one sensor reading in a few hundred is nonsense. In this example SPI runs at 4 MHz, I2C at 400 kHz, and the sensor is read every 10 ms. You need CS, SCLK, MOSI, MISO, SDA and SCL. Plan the sample rate and the capture.`,
        steps: [
          {
            ask: 'Which bus sets the sample rate?',
            md: `SPI needs at least 4 × 4 MHz = 16 MS/s. I2C needs at least 4 × 400 kHz = 1.6 MS/s. All channels share the analyser's one sample clock, so the faster bus decides: 16 MS/s.`,
          },
          {
            ask: 'Can the analyser do that on six channels?',
            md: `Check its documentation, because the maximum rate of a streaming analyser falls as you enable more channels. If it can't manage 16 MS/s on six, lower the SPI clock in a debug build: at 2 MHz the minimum drops to 8 MS/s.`,
          },
          {
            ask: 'How much would a blind capture need?',
            md: `A few hundred readings at one every 10 ms is several seconds. Five seconds at 16 MS/s is 5 × 16,000,000 = 80,000,000 samples per channel, and the bad reading may still fall outside it.`,
          },
          {
            ask: 'How do you avoid capturing all of that?',
            md: `Have the firmware raise a spare GPIO when it sees a nonsense value, add that pin as a seventh channel, and trigger on its rising edge. A 20 ms pre-trigger, two sensor reads, is 0.02 s × 16 MS/s = 320,000 samples, and it holds the transaction that went wrong.`,
          },
        ],
        takeaway: `The fastest bus sets the rate for every channel, and the channel count can cap that rate. For a rare fault, let the firmware mark the moment and keep only the pre-trigger history around it.`,
      },
      {
        t: 'predict',
        q: 'A UART runs at 115200 baud. You capture it at 200 kS/s and attach a UART decoder set to 115200. What does the decoder show?',
        choices: [
          {
            t: 'Correct bytes, because 200 kS/s is above the 115.2 kHz bit rate',
            why: `Being only a little above the bit rate gives you fewer than two samples per bit. Edge positions are then uncertain by more than half a bit, and the decoder can't find the centre of each bit.`,
          },
          {
            t: 'A mix of wrong bytes and framing errors',
            ok: true,
            why: `200 kS/s is 1.7 samples per bit. Each edge can be misplaced by up to one sample, which is 58 % of a bit. So some bits are read from their neighbour and some stop bits are missed.`,
          },
          {
            t: 'Nothing at all, because the decoder refuses a low sample rate',
            why: `Decoders generally run on whatever samples they're given. They don't know the capture is inadequate, so they still produce output.`,
          },
        ],
        reveal: `The signal on the wire is perfect and the firmware is correct. The capture manufactured the errors.\n\nSo before you believe a decode error, check the samples per bit. Then zoom in on the raw trace: if single bits have visibly different widths, the sample rate is too low.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'No ground, or ground connected last',
        md: `A logic analyser measures each channel against its own ground pin. With no ground wire, the inputs float relative to the target, and you capture noise that looks like fast random data.\n\nConnect ground **first**. If the target and the PC are powered from different supplies, the ground wire also equalises them, which is another reason to connect it before any signal line.`,
      },
      {
        t: 'widget',
        name: 'logic-analyzer',
        props: { capture: 'i2c-read' },
        caption:
          'Before you turn the decoder on, decode the transaction by hand. Find the start condition, the seven address bits, the R/W bit and each ACK.',
      },
      {
        t: 'exercise',
        prompt: `An SPI bus runs with an 8 MHz clock. Using the rule of at least four samples per clock period, what is the minimum sample rate you need? Answer in MS/s.`,
        hints: [
          `Four samples in every clock period means sampling at four times the clock frequency.`,
          `Work out 4 × 8 MHz.`,
        ],
        answer: { type: 'number', value: 32, tol: 0.5, unit: 'MS/s' },
        solution: `4 × 8 MHz = **32 MS/s**.\n\nA 24 MS/s analyser gives three samples per period, which isn't enough to place the data reliably relative to the clock edge. Reduce the SPI clock in a debug build, or use a faster analyser.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Why slow the bus down for debugging?',
        md: `Lowering the SPI or I2C clock in a debug build does two things. It lets a cheap analyser capture the bus, and it often makes an analog problem disappear.\n\nThat second effect is information. If the bug goes away at a tenth of the speed, it's probably electrical (edges, capacitance, timing margins). If it remains, it's probably logical (wrong command, wrong order, wrong data), and now you can capture it cleanly.`,
      },
      `## Putting it together: NACKs on a clean-looking capture

Here's a case where the capture looks fine and the bus still misbehaves. I2C on a 100 kHz bus is captured at 2 MS/s, which is 20 samples per clock and more than enough. The decoder reports that about one address byte in fifty is NACKed, meaning the sensor didn't acknowledge it, and the firmware agrees that reads sometimes fail. The capture shows textbook-square SDA and SCL.

Before you read on, decide what the capture can't tell you and what you'd measure next.

Start from what the capture is. It reports only whether each line was above about 1.4 V at each sample. Two different realities produce this same picture:

- The sensor really doesn't acknowledge sometimes. It's busy, or in reset, or the address is contested. That's a logic problem.
- The edges are slow. SDA rises so lazily that when the controller samples it, the level is near the threshold. The controller's input and the analyser's comparator have different thresholds, so they can disagree about what the bit was. That's an analog problem.

The analyser draws both as square edges, so it can't separate them. The next measurement is a scope on SDA and SCL with a ×10 probe, looking at rise time, exactly as in the previous lesson.

If the edges are sharp and the levels are solid, go back to the logic explanation, and capture the transaction *before* each NACK to see what the sensor was asked to do.`,
      {
        t: 'check',
        questions: [
          {
            q: 'In the NACK case, the scope shows SDA taking 1.2 µs to rise from 30 % to 70 % on that 100 kHz bus. What does that tell you?',
            kind: 'circuit',
            choices: [
              {
                t: 'The edge is too slow for standard mode, so treat it as electrical',
                ok: true,
                why: `Standard mode allows 1000 ns, and 1.2 µs is over that. Bits read near the threshold can explain the NACKs, so fix the edges (stronger pull-ups, less capacitance) before you look at the firmware.`,
              },
              {
                t: 'The edges are fine, because 1.2 µs is short next to the 10 µs clock',
                why: `The clock period isn't the limit that applies. The specification sets a maximum rise time, and a slower edge leaves the line near the threshold for longer than the bus is designed to tolerate.`,
              },
              {
                t: 'The capture was wrong, so recapture at a higher sample rate',
                why: `The analyser already had 20 samples per clock. A higher rate still records one bit per sample and still can't show how slowly the line rises.`,
              },
              {
                t: `The sensor is at fault, since slow edges can't cause NACKs`,
                why: `A slow edge can make two inputs disagree about a bit. If the sensor reads an address bit wrongly, it doesn't recognise its address and leaves the byte unacknowledged.`,
              },
            ],
          },
        ],
      },
      {
        t: 'refs',
        items: [
          { title: 'PulseView source and documentation', url: 'https://github.com/sigrokproject/pulseview' },
          { title: 'libsigrok (hardware drivers)', url: 'https://github.com/sigrokproject/libsigrok' },
        ],
      },
    ],
    quiz: [
      {
        q: 'What does a logic analyser store for each channel at each sample?',
        kind: 'concept',
        choices: [
          {
            t: 'One bit: whether the input was above the threshold',
            ok: true,
            why: `Reducing each sample to one bit is what makes many channels and long captures possible. It's also why the analog detail is lost.`,
          },
          {
            t: 'The voltage, at a lower resolution than a scope would record',
            why: `A plain logic channel has no voltage resolution at all. The instruments that also record voltage are mixed-signal scopes.`,
          },
          {
            t: 'The decoded protocol byte that was on the bus at that moment',
            why: `Decoding happens afterwards, in software, from the stored samples. The hardware knows nothing about protocols.`,
          },
        ],
      },
      {
        q: 'You need to capture a 1 Mbit/s UART. Which sample rate is the lowest sensible choice?',
        kind: 'concept',
        choices: [
          {
            t: '4 MS/s',
            ok: true,
            why: `Four samples per bit is the practical minimum for an asynchronous signal. If your analyser can go faster, more is better.`,
          },
          {
            t: '1 MS/s, one sample per bit',
            why: `With one sample per bit, the sample can land on an edge every time. Any difference between the two clocks also slides it from one bit into the next.`,
          },
          {
            t: '2 MS/s, twice the bit rate',
            why: `Two samples per bit satisfies a sampling theorem for sine waves. It still leaves edge positions uncertain by half a bit, and a UART decoder can't tolerate that.`,
          },
        ],
      },
      {
        q: 'An analyser with a fixed threshold of about 1.5 V is connected to a 1.8 V I2C bus. What is the risk?',
        kind: 'circuit',
        choices: [
          {
            t: 'A valid high is barely above the threshold, so noise or slow edges flip bits',
            ok: true,
            why: `The margin between a 1.8 V high and a 1.5 V threshold is a few hundred millivolts. That's far less than the analyser was designed around.`,
          },
          {
            t: "The analyser's inputs will be damaged by the low bus voltage",
            why: `Low voltages don't damage inputs. The voltage hazard is on the high side, when you exceed the stated maximum.`,
          },
          {
            t: 'There is none, since a 1.8 V high is still above a 1.5 V threshold',
            why: `"Nominally above the threshold" leaves out noise, ringing and the time the edge spends near that level.`,
          },
        ],
      },
      {
        q: 'A decoder shows framing errors on a UART capture. The device itself prints correctly to a serial terminal. What should you check first?',
        kind: 'concept',
        choices: [
          {
            t: "Samples per bit and the decoder's baud setting",
            ok: true,
            why: `A working terminal proves the signal on the wire is fine. So the error has to be in how the capture was taken or how it was decoded.`,
          },
          {
            t: "The accuracy of the device's crystal oscillator",
            why: `If the clock were far enough off to cause framing errors, the serial terminal would show garbage as well.`,
          },
          {
            t: "The firmware's UART driver and its baud-rate divisor",
            why: `A driver bug would change what the terminal receives too. Here the terminal is fine and only the capture disagrees.`,
          },
        ],
      },
      {
        q: 'Why is "raise a spare GPIO when the firmware detects the bad value" a good trigger for a rare fault?',
        kind: 'concept',
        choices: [
          {
            t: 'It marks the exact moment, and pre-trigger memory shows what led to it',
            ok: true,
            why: `The firmware knows what "bad" means better than any trigger pattern could. And every analyser has an edge trigger, so this works on any of them.`,
          },
          {
            t: 'GPIO edges are faster than protocol signals, so the capture is more precise',
            why: `Edge speed doesn't come into it. A trigger is only as useful as the event it picks out, and a fast edge picks out nothing by itself.`,
          },
          {
            t: 'It stops the firmware so the bus stays frozen for inspection',
            why: `Setting a pin doesn't halt anything. The analyser records history. It doesn't hold the bus.`,
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 4
  {
    id: 'dbg-uart-recon',
    title: 'The debug UART: finding it and listening',
    minutes: 45,
    summary: `How to locate ground, identify TX, measure the voltage, work out the baud rate and read the boot log, all without damaging anything.`,
    skills: ['dbg-uart-find'],
    blocks: [
      `## What a debug UART is and why to look for it

Almost every embedded product (a router, a smart plug, an old development kit) has a serial console somewhere, because the people who built it needed one. A **debug UART** is that console: a serial port the developers used to watch the device start up and to type commands at it. On a board with no documentation it's often a row of unlabelled holes near the processor.

It's worth finding because of what it gives you. Once you're connected, the device will often report its bootloader, its memory layout and its firmware version, and it may offer a prompt.

This lesson gives you a procedure for working out which hole is which on a board you own, with no schematic and without connecting anything that could do damage. You'll use all three instruments from the earlier lessons along the way.`,
      {
        t: 'callout',
        kind: 'security',
        md: `Work only on hardware you own or have written permission to examine.\n\nA debug console is one of the most common ways into an embedded device. That's why this lesson is paired with defences: at the end you'll list what a product should do about its own console.`,
      },
      `## What a UART looks like electrically

To find the port, you need to know what its pins look like to a meter. Recall from the protocols section that a UART line **idles high**. Each byte is a start bit (low), then the data bits least-significant first, an optional parity bit, and one or more stop bits (high). There's no clock wire, so both ends agree on the bit time in advance.

That behaviour gives each pin a signature you can measure in three situations:

| Pin | Unpowered | Powered, idle | During boot |
|---|---|---|---|
| **GND** | Continuity to ground plane, shields, connector shells | 0 V | 0 V |
| **VCC** | Continuity to a supply rail | Steady at the rail voltage | Steady |
| **TX** (device output) | No continuity to ground or supply | High (near the rail voltage), driven | Pulses low: activity |
| **RX** (device input) | No continuity to ground or supply | Often high through a pull-up, sometimes floating | No activity |

Notice the trap in the middle column: TX and VCC both read "high" on a meter at idle. What separates them is the last column. TX **moves** when the device prints, and VCC never does.`,
      {
        t: 'figure',
        caption: `One 8N1 frame carrying 0x55, the character U: a low start bit, the data bits least-significant first, and a high stop bit. Because 0x55 alternates every bit, each pulse is exactly one bit long.`,
        svg: `<svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><g stroke="var(--line)" stroke-dasharray="3 3"><line x1="90" y1="62" x2="90" y2="140"/><line x1="140" y1="62" x2="140" y2="140"/><line x1="190" y1="62" x2="190" y2="140"/><line x1="240" y1="62" x2="240" y2="140"/><line x1="290" y1="62" x2="290" y2="140"/><line x1="340" y1="62" x2="340" y2="140"/><line x1="390" y1="62" x2="390" y2="140"/><line x1="440" y1="62" x2="440" y2="140"/><line x1="490" y1="62" x2="490" y2="140"/><line x1="540" y1="62" x2="540" y2="140"/><line x1="590" y1="62" x2="590" y2="140"/></g><path d="M30 70 H90 V130 H140 V70 H190 V130 H240 V70 H290 V130 H340 V70 H390 V130 H440 V70 H490 V130 H540 V70 H650" fill="none" stroke="var(--sig1)" stroke-width="2.5"/><g text-anchor="middle" fill="currentColor"><text x="60" y="55">idle</text><text x="115" y="55">0</text><text x="165" y="55">1</text><text x="215" y="55">0</text><text x="265" y="55">1</text><text x="315" y="55">0</text><text x="365" y="55">1</text><text x="415" y="55">0</text><text x="465" y="55">1</text><text x="515" y="55">0</text><text x="565" y="55">1</text><text x="620" y="55">idle</text></g><g text-anchor="middle" fill="var(--muted)"><text x="115" y="160">start</text><text x="165" y="160">D0</text><text x="215" y="160">D1</text><text x="265" y="160">D2</text><text x="315" y="160">D3</text><text x="365" y="160">D4</text><text x="415" y="160">D5</text><text x="465" y="160">D6</text><text x="515" y="160">D7</text><text x="565" y="160">stop</text></g><path d="M140 178 V190 M140 184 H190 M190 178 V190" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="200" y="190" fill="currentColor">one bit: 8.68 µs at 115200 baud</text><text x="340" y="220" text-anchor="middle" fill="currentColor">0x55 = 0101 0101, sent D0 first</text></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'With the power off, a candidate pin has no continuity to ground or to a supply. Powered, the meter reading on it wanders around 1.2 V on a 3.3 V board, and it shows no activity during boot. What is it most likely to be?',
            kind: 'circuit',
            choices: [
              {
                t: 'RX, a device input left floating',
                ok: true,
                why: `An input with no pull-up isn't driven by anything, so its voltage drifts. The table allows for exactly this: RX is sometimes floating, and it shows no activity at boot.`,
              },
              {
                t: 'TX, caught partway through printing a byte',
                why: `A transmitting line idles high between bytes and reads near the rail at idle. A pin that never shows boot activity isn't carrying the device's output.`,
              },
              {
                t: 'VCC, from a weak or overloaded regulator',
                why: `A supply pin has continuity to a supply rail with the power off, and this pin has none. A supply also holds a steady voltage instead of wandering.`,
              },
            ],
          },
        ],
      },
      `## The procedure on real hardware

### 1. Look

Start with your eyes. The candidates are:

- 3- to 6-pin headers, or unpopulated rows of pads, near the main processor;
- test points labelled \`TX\`, \`RX\`, \`TP\`, \`J\` or \`CON\`;
- traces that run from the processor to a header through small series resistors.

Search for the board markings and the processor's datasheet as well. Which pins of the chip are its UART pins is a fact you can look up.

### 2. Power off: find ground

Put the meter in continuity mode and hold one probe on a known ground: the USB shell, the metal can over the radio, or the negative pad of a large capacitor. Touch each candidate pin with the other probe. The one that beeps is GND. A pin that beeps to a known supply net is VCC.

### 3. Power on: measure every pin's voltage

Put the meter in DC volts with the black probe on the GND you found, and record the voltage on each pin. You now know the **logic level** of the port (3.3 V, 1.8 V, occasionally 5 V), and that decides which adapter you may use. Do not skip this step.

### 4. Find TX by its activity

Power-cycle the board while you watch each high pin on the meter. VCC stays put. TX dips or flickers for a moment during boot. Why would a meter show that? While the device is printing, the line spends part of its time low, and the meter shows the average, exactly as in the multimeter lesson.

A scope or logic analyser makes it obvious: you see bursts of pulses for a few seconds after power-up.

### 5. Work out the baud rate

Capture the TX line and measure the **shortest pulse**. It's one bit, so

\`baud ≈ 1 / (shortest pulse width)\`

Snap the result to a standard rate. The most common by far are 115200 and 9600. Others include 19200, 38400, 57600, 230400, 460800 and 921600.

Then check your answer: with the right rate, the text becomes readable. The usual frame is 8 data bits, no parity, 1 stop bit ("8N1").

### 6. Connect, listening only

Use a **USB-to-UART adapter**, a small board that gives your computer a serial port, set to the target's voltage.

- adapter **GND** → board GND
- adapter **RX** → board **TX**
- leave adapter TX and VCC unconnected

Open a terminal at the rate you found and power-cycle the board. Connect adapter TX → board RX only when you have something to send, and only after you've confirmed that the adapter's TX voltage matches the board.`,
      {
        t: 'ascii',
        text: `  Board header          USB-to-UART adapter (set to the BOARD's voltage)
  ------------          -------------------
   GND  o-------------------o GND        always, and first
   TX   o-------------------o RX         board talks, adapter listens
   RX   o- - - - - - - - - -o TX         only when you need to type
   VCC  o        (nothing)  o VCC/3V3    do not connect`,
        caption: `TX goes to RX: the board talks and the adapter listens. The board has its own power supply, so the adapter doesn't need to feed it.`,
      },
      {
        t: 'callout',
        kind: 'warn',
        title: 'Never connect VCC unless you mean to power the board from the adapter',
        md: `The board is already powered by its own supply. If you join the adapter's VCC to the board's VCC, you connect two regulators with slightly different output voltages directly together, and each tries to drag the other to its own level.\n\nIt gets worse if the voltages differ. If the adapter's pin is 5 V and the board is 3.3 V, you put 5 V on a 3.3 V rail and can destroy every chip on it.\n\nA UART link needs a common ground and signal wires. It doesn't need a shared supply.`,
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: the first connection to an unknown header',
        md: `Make every connection with the board unpowered. Attach the grabbers or solder a short header, check by eye that no wire touches a neighbouring pad, and only then switch on. Holding a jumper wire against a pad by hand while the board runs is how a slip shorts TX to the supply pin beside it.\n\nUse one power source, the board's own. Measure the adapter's TX with a meter before it goes anywhere near the board, and leave it disconnected until you need to type.\n\nIf the board runs from a supply whose ground you don't know, such as a product powered from the mains, don't join your PC's ground to it until you've found out where that ground sits. Practise the whole procedure on a cheap board you own before you try it on one you care about.`,
      },
      `### 3.3 V and 5 V adapters

A USB-to-UART adapter is built around a bridge chip (FTDI FT232, Silicon Labs CP210x, WCH CH340 and others) that appears to the computer as a serial port. What matters electrically is the voltage of its TX output and what its RX input tolerates.

- Many adapters have a jumper or switch for 3.3 V or 5 V I/O. Some are fixed. Some have a "3V3" pin that's only a small regulator output, while the signals remain 5 V.
- **Measure the adapter's TX pin with a meter before first use.** It idles high, so the reading is its logic level.
- A 5 V TX into a 3.3 V input that isn't 5 V-tolerant drives current through the input's protection diode into the rail. It may work for a while, and it may damage the pin.
- A 1.8 V target needs a 1.8 V adapter or a level shifter. It fails in both directions otherwise: a 3.3 V adapter is too high for the target's input, and the target's 1.8 V high may not reach the adapter's input threshold.

On Linux the adapter shows up as \`/dev/ttyUSB0\` or \`/dev/ttyACM0\`. Run \`dmesg | tail\` right after you plug it in to see the name. Any terminal program works:`,
      {
        t: 'code',
        lang: 'sh',
        status: 'hw',
        caption: 'Three ways to open the port. These only do something useful with an adapter attached.',
        code: String.raw`picocom -b 115200 /dev/ttyUSB0            # exit with Ctrl-A Ctrl-X
python3 -m serial.tools.miniterm /dev/ttyUSB0 115200
screen /dev/ttyUSB0 115200                # exit with Ctrl-A k`,
        explain: [
          {
            lines: '1-3',
            md: 'All three commands open the serial device at the given baud rate with 8N1 framing, so use whichever you have installed. If you get "permission denied", your user needs access to the device node. The common way to get it is membership of the `dialout` group.',
          },
        ],
      },
      {
        t: 'check',
        questions: [
          {
            q: `The board's UART measured 3.3 V, and you now want to type, so the adapter's TX has to go to the board's RX. With the adapter plugged into the PC and nothing else connected, its TX pin reads 4.9 V. What do you do?`,
            kind: 'circuit',
            choices: [
              {
                t: 'Change the I/O setting, then measure again',
                ok: true,
                why: `The adapter's TX idles high, so 4.9 V is its logic level. A 5 V output into a 3.3 V input can push current through the input's protection diode, so you fix the setting and confirm it with the meter before any wire goes on.`,
              },
              {
                t: `Connect it, since the board's pull-up holds RX at 3.3 V`,
                why: `A pull-up is a weak resistor. A driven output overpowers it and sets the pin to the adapter's level, which here is above the board's rail.`,
              },
              {
                t: `Join the adapter's 3V3 pin to VCC first to share a reference`,
                why: `The reference a UART needs is ground, which is already joined. Joining supplies sets two regulators against each other and does nothing to the TX level.`,
              },
              {
                t: 'Connect it briefly and check that the board still works',
                why: `Stress from an over-voltage input may not show at once. A pin that works after a short test can still have been damaged, and the test tells you nothing a meter couldn't tell you first.`,
              },
            ],
          },
        ],
      },
      `## Worked example: four unlabelled pads

Let's run the procedure on a concrete board. A board you own has a row of four pads, P1 to P4, next to the processor. You follow steps 2 to 4 and fill in a table as you go.

| Pad | Step 2: continuity, power off | Step 3: DC volts, powered and idle | Step 4: during a power-cycle |
|---|---|---|---|
| P1 | no beep to ground or to the 3V3 rail | 3.28 V | dips to about 2.6 V for two seconds, then returns |
| P2 | beeps to the USB shell | 0.00 V | 0.00 V |
| P3 | no beep to ground or to the 3V3 rail | 3.30 V | steady |
| P4 | beeps to the 3V3 rail | 3.30 V | follows the rail up and stays |

Now reason through it one pad at a time, starting with the two that the power-off test settles:

- **P2** is ground. It has continuity to the shell and reads 0 V always.
- **P4** is the supply. It has continuity to the rail. Never connect it to the adapter.
- **P1 and P3** both idle high, which is what both UART lines do, so step 3 can't separate them. Step 4 does. P1's average falls during boot because the line spends part of that time low. It's being **driven with data**, so it's the board's **TX**.
- **P3** is high but never moves, and it has no continuity to the rail. That's an input held high by a pull-up: the board's **RX**.
- The logic level is 3.3 V, so a 3.3 V adapter is safe. A 5 V adapter is not.

The connection for listening is adapter GND to P2, adapter RX to P1, and nothing else.

What if step 4 had shown **no** pad moving? The conclusion would not be "pick one and try". It would be that the console is silent, disabled or somewhere else, and the next measurement is a logic analyser on both candidates for a longer time.

## Worked example: from pulse width to baud rate

You've found TX. Now for its speed. With cursors on a capture you measure pulses of 8.7 µs, 17.4 µs and 26 µs. The shortest is 8.7 µs, so take that as one bit:

\`1 / 8.7 µs = 114,943 bit/s\`

The nearest standard rate is 115200, which is 0.2 % away.

Before you trust that, check the other pulses against it. They come out as 2.00 and 3.00 bit times, and that's what a real UART produces: every pulse is a whole number of bits. This consistency check matters. If the pulses were 1.0, 1.5 and 2.3 bit times, then either the "shortest pulse" wasn't one bit, or the signal isn't a UART.

The program below does this arithmetic. It was compiled and run on the host with the inputs shown.`,
      {
        t: 'code',
        lang: 'c',
        status: 'host-tested',
        caption:
          'The core of the calculation from examples/debugging/baud_guess.c. Running `./baud_guess 8.7 17.4 26` prints "shortest pulse 8.70 us -> 114943 bit/s raw" and "nearest standard rate 115200 baud (0.2% away)".',
        code: String.raw`static const long standard[] = { 1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880,
                                 115200, 230400, 460800, 921600, 1000000, 1500000, 2000000 };

double raw = 1e6 / shortest;                 /* shortest pulse in microseconds */
long best = standard[0];
double best_err = 1e9;
for (size_t i = 0; i < sizeof standard / sizeof standard[0]; i++) {
    double err = (raw - (double)standard[i]) / (double)standard[i];
    if (err < 0) err = -err;
    if (err < best_err) { best_err = err; best = standard[i]; }
}`,
        explain: [
          {
            lines: '1-2',
            md: 'The table of standard rates to compare against. 74880 is included because some boot ROMs use it. It is not a rate most terminal programs offer in their menus.',
          },
          {
            lines: '4',
            md: 'This assumes the shortest pulse is one bit. A pulse of `shortest` microseconds then means `1e6 / shortest` bits per second.',
          },
          {
            lines: '7-10',
            md: 'The loop works out the relative error against each standard rate and keeps the closest. UART receivers tolerate a few percent of mismatch in total, so if the best match is more than about 5 % away, be suspicious of it.',
          },
        ],
      },
      {
        t: 'worked',
        title: 'Trusting a baud estimate taken at a low sample rate',
        problem: `You capture a board's TX at 1 MS/s. The shortest pulse spans 17 samples, and a pulse that looks twice as long spans 35 samples. Each width can be off by about one sample. Which standard rate is it, and how sure can you be?`,
        steps: [
          {
            ask: 'How uncertain is the shortest pulse?',
            md: `At 1 MS/s one sample is 1 µs, so 17 samples means 17 µs, give or take 1 µs: anywhere from 16 to 18 µs.`,
          },
          {
            ask: 'What range of baud rates does that allow?',
            md: `1 / 18 µs ≈ 55,556 bit/s and 1 / 16 µs = 62,500 bit/s. Of the standard rates listed in step 5, only 57600 falls in that range.`,
          },
          {
            ask: 'How does the longer pulse sharpen the estimate?',
            md: `35 samples over two bits is 17.5 µs per bit, and the one-sample error is now shared by two bits, so it's half as large per bit. 1 / 17.5 µs ≈ 57,143 bit/s, 0.8 % from 57600. The shortest pulse alone gave 1 / 17 µs ≈ 58,824 bit/s, 2.1 % away.`,
          },
          {
            ask: 'How do you confirm it before you trust it?',
            md: `At 57600 a bit lasts 1 / 57600 ≈ 17.36 µs. The two pulses are 17 / 17.36 ≈ 1.0 and 35 / 17.36 ≈ 2.0 bit times, both close to whole numbers. Then decode at 57600 8N1 and check that the text reads.`,
          },
        ],
        takeaway: `A width measured in samples carries about one sample of error. Measure over the longest pulse you can identify, or capture at a higher rate, and confirm the result with the whole-number check before you decode.`,
      },
      {
        t: 'predict',
        q: 'A capture of the first byte after reset shows the line going low, and the shortest pulse you can find anywhere in the first 200 ms is 208 µs. The text decodes as garbage at 4800 baud (1/208 µs ≈ 4808). What is the most likely explanation?',
        choices: [
          {
            t: 'The device uses a non-standard rate close to 4800, which no terminal offers',
            why: `A rate within 0.2 % of a standard one isn't the problem. Being that close is evidence that the arithmetic was right for the pulse you measured.`,
          },
          {
            t: 'The capture held no isolated bit: 208 µs is two bits at 9600',
            ok: true,
            why: `The shortest pulse is one bit only if the data happens to include an isolated 0 or 1. Two equal bits side by side look like one pulse of twice the width.`,
          },
          {
            t: 'The device uses 7 data bits and even parity instead of 8N1',
            why: `A framing mismatch garbles some characters. But a bit time measured from the pulse widths would still decode into mostly recognisable text.`,
          },
        ],
        reveal: `The rule "shortest pulse = one bit" only holds if the capture contains a lone bit somewhere. Measure across more data, or try the next rates up.\n\nBytes such as \`U\` (0x55) alternate every bit, so they give you a true one-bit pulse. If doubling the rate turns garbage into text, you had measured two bits.`,
      },
      {
        t: 'widget',
        name: 'logic-analyzer',
        props: { capture: 'uart-unknown-baud' },
        caption: 'Find the shortest pulse with the cursors, convert it to a standard baud rate, and only then decode.',
      },
      `## What a boot log tells you

Once the text is readable, read all of it. A **boot log** is the text the device prints on its console while it starts up, and it commonly gives away:

- the bootloader's name and version, and often its build date;
- the amount of RAM and flash, and the flash chip's identity;
- a partition or memory map with offsets and sizes;
- the firmware or kernel version and its command line;
- a message such as "press any key to stop autoboot", which is an invitation to a bootloader prompt;
- error messages that name files, addresses and functions.

Some of that text comes from before your own code starts. On Espressif chips the ROM bootloader itself prints a reset reason and boot mode on UART0 before any of your code runs.

On the original ESP32 that output is at 115200 baud with the usual 40 MHz crystal. A board with a different crystal frequency prints its ROM messages at a different rate, which is one reason 74880 is in the table above.

ESP-IDF's second-stage bootloader then logs the partition table. This is why \`idf.py monitor\` shows text even when your application crashes immediately.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: at a bootloader prompt',
        md: `A bootloader prompt is a tool for changing the device. Its commands can rewrite stored settings, erase flash or write a new image, and on your only unit a wrong command can leave it unable to boot.\n\nWhile you're exploring, read before you type. Save the full boot log first, and use only commands that display information until the bootloader's documentation tells you what each of the others does. Before you change anything, make sure you have a way to put the original firmware back.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'TX to TX',
        md: `If you connect the board's TX to the adapter's TX, you get two outputs driving one wire and no data. It's the single most common serial wiring error.\n\nLabels make it worse, because some boards label a pin by what it *is* and some by what you should *connect to it*. Trust the measurement instead: the pin that shows activity at boot is the device's output, and it goes to the adapter's **RX**.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Why listen before you talk?',
        md: `A receive-only connection can't change the device's behaviour, and it exposes your adapter's input only to the board's known output voltage.\n\nConnecting your TX is the step that can inject current, interrupt a boot, or type into a bootloader. Do it second, on purpose, after the voltage check.`,
      },
      {
        t: 'exercise',
        prompt: `On an unknown board's serial line, the shortest pulse you measure is 26.0 µs, and other pulses are 52 µs and 104 µs. Which standard baud rate is this?`,
        hints: [
          `Which of the three pulses can be a single bit, and what would the other two then be in bit times? Check that they come out as whole numbers.`,
          `One bit lasts as long as the shortest pulse. How many of those fit in one second? Mind the unit: the width is in microseconds.`,
          `The method is baud ≈ 1 / (shortest pulse in seconds). Then pick the nearest rate from the list of standard rates in step 5, and check that it's within a few percent.`,
        ],
        answer: { type: 'number', value: 38400, tol: 1, unit: 'baud' },
        solution: `Take the shortest pulse as one bit: 1 / 26.0 µs = 38,462 bit/s. The nearest standard rate is **38400** (bit time 26.04 µs), which is 0.2 % away.\n\nNow the consistency check. The other pulses are 2 and 4 bit times, both whole numbers, so the result holds up.`,
      },
      `## Turning it round: defending your own console

Everything you did in this lesson, someone else can do to a product you ship. If the product has a UART console on a header, an attacker who owns one unit will do everything in this lesson within ten minutes.

So here's the task from the other side. List what the console should and shouldn't do in production, and how you'd verify each point.

| Risk | Defence | How to verify |
|---|---|---|
| Boot log reveals memory layout, versions and paths | Reduce production log level; do not print secrets or key material at any level | Capture the full boot log of a production build and read every line |
| Bootloader prompt reachable by keypress | Disable the interactive prompt or the autoboot delay in production builds | Hold a key down during power-up on a production unit |
| Shell or command interface with no authentication | Remove it, or require authentication that is unique per device | Try every documented and undocumented command on a production unit |
| ROM bootloader download mode reachable over the same UART | Use the chip's mechanism for restricting it (on Espressif chips, see the security guide for the UART download-mode eFuses) | Attempt to enter download mode and read flash |
| Removing the header as a "fix" | It is not one: the pads and the chip pins remain | Probe the processor pins directly |

The last row deserves a comment. Physical obscurity, such as leaving a header unpopulated or removing silkscreen, costs an attacker minutes. The real control is what the firmware and the chip's configuration do when someone connects.`,
      {
        t: 'worked',
        title: 'Locking down your own console without locking yourself out',
        problem: `Your product's production build still offers a bootloader prompt, and its ROM download mode is unrestricted. You plan to disable the prompt in firmware and to restrict download mode, which on Espressif chips is set by eFuses (one-time-programmable bits). Plan the order of work so that a mistake can't leave you with units you can no longer update.`,
        steps: [
          {
            ask: 'Which change can be undone, and which cannot?',
            md: `Disabling the prompt is a firmware change: if it's wrong, you flash a corrected build. Restricting download mode by eFuse is permanent, because an eFuse can't be returned to its unprogrammed state.`,
          },
          {
            ask: 'What must already work before the permanent step?',
            md: `Another way to install firmware. If download mode is how you reflash units today, confirm on a test unit that your field update path installs a new image end to end, so you aren't relying on the path you're about to restrict.`,
          },
          {
            ask: 'Where do you try the eFuse change first?',
            md: `On a development unit you can afford to lose. Burn it there, then repeat every check in the table: capture the full boot log, hold a key during power-up, try to enter download mode and read flash, and run your update path end to end.`,
          },
          {
            md: `Only then apply it to production, to a small batch first. Check one unit from that batch the same way before you fuse the rest.`,
          },
        ],
        takeaway: `Do the reversible control first, prove the recovery path, and rehearse the permanent step on a spare unit. The same order applies to any fuse-based security setting.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You plan to restrict ROM download mode by eFuse across a product line. Which step has to come before the first production unit is fused?',
            kind: 'security',
            choices: [
              {
                t: 'Proving on a fused spare that updates still work',
                ok: true,
                why: `Once fused, a unit can't go back. Rehearsing on a spare shows you that the update path survives the change while a mistake still costs only one board.`,
              },
              {
                t: 'Removing the debug header so nobody can reach the pads',
                why: `The pads and chip pins stay reachable without the header. It also does nothing to show that fused units can still be updated.`,
              },
              {
                t: 'Moving the console to an unusual baud rate first',
                why: `One pulse measurement recovers the rate, and the rate has no bearing on whether fused units can still be updated.`,
              },
              {
                t: 'Fusing every unit at once so that they all match',
                why: `Fusing everything in one step lets a mistake reach every unit before you've seen its effect on one, and eFuses can't be returned to their old state.`,
              },
            ],
          },
        ],
      },
      {
        t: 'widget',
        name: 'protocol-debug',
        props: { scenario: 'tx-rx-swapped' },
        caption: `A serial link that carries no data. Diagnose it from the symptoms before you change any wire.`,
      },
      {
        t: 'exercise',
        prompt: `A 4-pad header on a board you own measures as follows. Pad A: beeps to the USB shell with power off. Pad B: no continuity to ground or supply; 1.79 V when powered; steady during a power-cycle. Pad C: no continuity to ground or supply; 1.80 V idle; the meter reading sags to about 1.4 V for a second after power-up. Pad D: continuity to a rail that measures 1.80 V.\n\nWhich pad do you connect to your adapter's **RX** pin? Answer with the pad letter. Then decide whether your 3.3 V adapter may be used.`,
        hints: [
          `Sort the pads first: which one is ground, and which one is a supply? You can identify those two with the power off.`,
          `That leaves two pads, and both idle high. What does a transmitting line do to a meter's average reading that a quiet input doesn't?`,
          `The pad whose reading moves during boot is the board's output, and an output goes to the adapter's input. As a separate question, compare the logic level you measured with the adapter's.`,
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(pad\\s*)?[cC]\\b'],
          nudge: "Which pad shows activity during boot? That is the board's TX, and TX goes to the adapter's RX.",
        },
        solution: `Start with the power-off results: pad A is ground and pad D is the supply. That leaves B and C, which both idle high. **Pad C** sags during boot, so it's the board's TX, and it goes to the adapter's RX. Pad B is the board's RX.\n\nNow the adapter. The port runs at **1.8 V**, so a 3.3 V adapter must not be connected as it is. Its TX would drive 3.3 V into a 1.8 V input, and the board's 1.8 V high may not reach a 3.3 V adapter's input threshold reliably. Use a 1.8 V adapter or a level shifter.\n\nListening only (adapter RX on pad C, grounds joined) doesn't over-voltage the board. But whether the adapter reads 1.8 V as a high is something to check in its datasheet, not to assume.`,
      },
      {
        t: 'refs',
        items: [
          {
            title: 'ESP-IDF: USB Serial/JTAG controller console',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/usb-serial-jtag-console.rst',
            note: `On ESP32-S3/C3/C6 the console can be a USB CDC port, so you don't need an external adapter.`,
          },
          { title: 'esptool (serial bootloader utility)', url: 'https://github.com/espressif/esptool' },
        ],
      },
    ],
    quiz: [
      {
        q: 'On a powered 4-pin header, two pins read 3.3 V on a meter. How do you tell TX from VCC without a scope?',
        kind: 'circuit',
        choices: [
          {
            t: 'Power-cycle and watch both: TX dips during boot, VCC stays',
            ok: true,
            why: `While the device prints, TX spends part of the boot time low, and that pulls the meter's average down. A supply rail doesn't move.`,
          },
          {
            t: 'VCC is always the pin at the end of the header, next to ground',
            why: `Debug headers have no standard pin order, so position is a guess. A wrong guess here connects a supply rail to an adapter input.`,
          },
          {
            t: 'Short each to ground briefly and see which one resets the board',
            why: `Shorting a supply rail to ground is destructive, and shorting an output can damage its driver. Identifying a pin should never require a short.`,
          },
        ],
      },
      {
        q: 'Why measure the pin voltages before choosing an adapter?',
        kind: 'circuit',
        choices: [
          {
            t: "The port's logic level decides which adapter is safe to connect to it",
            ok: true,
            why: `It matters in both directions. A 5 V adapter output can over-voltage a 3.3 V or 1.8 V input, and a low-voltage target may not drive a higher-voltage adapter's input high enough.`,
          },
          {
            t: 'The voltage tells you the baud rate, since faster ports run lower',
            why: `Bit time and signal level are independent of each other. You get the baud rate from pulse widths, and amplitude tells you nothing about it.`,
          },
          {
            t: 'Adapters only work if the voltage is exactly 3.30 V',
            why: `Logic thresholds are ranges, not exact values. What you need to worry about is the absolute maximum on the receiving pin and the thresholds on both sides.`,
          },
        ],
      },
      {
        q: 'The shortest pulse on a serial line is 104 µs and others are 208 µs and 312 µs. Which setting should you try first?',
        kind: 'concept',
        choices: [
          {
            t: '9600 baud, 8N1',
            ok: true,
            why: `1/104 µs is about 9615 bit/s, which is 0.2 % from 9600. The other pulses are whole multiples of that bit time, so the result is consistent.`,
          },
          {
            t: '115200 baud, 8N1',
            why: `At 115200 a bit lasts about 8.7 µs. A 104 µs pulse would then be twelve bits, which is longer than a whole frame can hold one level.`,
          },
          {
            t: '4800 baud, 8N1',
            why: `At 4800 a bit lasts about 208 µs, so a 104 µs pulse would be half a bit. A UART never produces half a bit.`,
          },
        ],
      },
      {
        q: "You connect adapter RX to board TX and adapter GND to board GND, and see readable text. You then also connect the adapter's 5 V pin to the board's VCC pin, which measured 3.3 V. What happens?",
        kind: 'circuit',
        choices: [
          {
            t: '5 V is forced onto the 3.3 V rail, which can destroy the parts powered from it',
            ok: true,
            why: `You've joined the adapter's supply to the board's regulator. The higher of the two pushes the rail above what 3.3 V parts tolerate.`,
          },
          {
            t: "Nothing, because the board's regulator blocks reverse current",
            why: `Even if the regulator survives, the rail itself is raised to the higher voltage, and every chip powered from that rail sees it.`,
          },
          {
            t: 'The serial data becomes more reliable because the supplies are shared',
            why: `A serial link only needs a shared ground reference. Sharing supplies doesn't improve the signal at all, and it sets two sources fighting each other.`,
          },
        ],
      },
      {
        q: "Which change gives the strongest protection for a production device's console?",
        kind: 'security',
        choices: [
          {
            t: 'Authenticate or remove the console commands and restrict ROM download mode',
            ok: true,
            why: `These change what the device will do for someone who connects. Once an attacker has found the pins, that's the only thing that matters.`,
          },
          {
            t: 'Leaving the header unpopulated so there is nothing to plug into',
            why: `The pads, vias and chip pins are still there, and someone can probe them or solder to them in minutes.`,
          },
          {
            t: 'Using an unusual baud rate that terminal programs do not offer',
            why: `Anyone can recover the rate from one pulse-width measurement, the way you did in this lesson.`,
          },
          {
            t: 'Covering the processor and its pads in hard epoxy so the pins cannot be reached',
            why: `It raises the effort needed to reach the pins. But the console still works fully for anyone who gets to the traces or removes the epoxy.`,
          },
        ],
      },
      {
        q: "You see no output at all on the adapter. The board's TX pin shows activity on a logic analyser. Which cause fits?",
        kind: 'circuit',
        choices: [
          {
            t: "The board's TX is wired to the adapter's TX, not its RX",
            ok: true,
            why: `The adapter never receives on its TX pin. So the terminal stays empty even though the board is transmitting.`,
          },
          {
            t: 'The baud rate is wrong, so the adapter discards every character',
            why: `A wrong rate gives you garbage characters, not silence. Something arrives at the receiver either way.`,
          },
          {
            t: 'The board uses 8E1 framing and the terminal is set to 8N1',
            why: `A parity mismatch corrupts or flags characters, but it still delivers them. Complete silence has a different kind of cause.`,
          },
        ],
      },
    ],
  },
];

const glossary: GlossaryTerm[] = [
  {
    term: 'Burden voltage',
    def: `The voltage dropped across a multimeter's internal shunt while it measures current. Whatever the shunt drops is subtracted from what the circuit you're testing receives.`,
  },
  {
    term: 'Bandwidth (oscilloscope)',
    def: `The frequency at which the scope displays a sine wave at about 70 % (−3 dB) of its true amplitude. To show digital edges honestly you need several times the signal's fundamental.`,
  },
  {
    term: 'Probe compensation',
    def: `Adjusting the trimmer of a ×10 probe against the scope's calibration square wave, so that the probe's divider is flat across frequency.`,
  },
  {
    term: 'Trigger',
    def: `The condition that defines time zero for a capture, such as an edge crossing a level. Pre-trigger memory keeps what happened before it, so you can see the lead-up.`,
  },
  {
    term: 'Logic analyser',
    def: `An instrument that records many digital channels as one bit per sample and decodes protocols from them. It shows you no analog detail.`,
  },
  {
    term: 'Protocol decoder',
    def: `Software that turns captured edges into protocol events (bytes, addresses, ACKs). You can stack decoders, for example I2C and then an EEPROM decoder on top of it.`,
  },
  {
    term: 'sigrok',
    def: 'An open-source signal analysis suite. **PulseView** is its GUI and **sigrok-cli** is its command line.',
  },
  {
    term: 'USB-to-UART adapter',
    def: `A bridge chip on a small board. It gives your computer a serial port and gives the target logic-level TX/RX pins. Its I/O voltage must match the target.`,
  },
  {
    term: 'Boot log',
    def: `The text that the ROM, bootloader and firmware print on a console during start-up. It's a primary source of information about an unfamiliar device.`,
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'Multimeter reads a correct rail voltage but the board resets under load',
    area: 'Power',
    causes: `The meter shows you an average. A droop that lasts microseconds to milliseconds trips the brown-out detector without moving the reading.`,
    fix: `Capture the rail at the MCU supply pin with a scope. Use DC coupling, a falling-edge trigger set a little below nominal, and Normal mode.`,
  },
  {
    symptom: 'Scope shows heavy ringing on every digital edge',
    area: 'Measurement',
    causes: `Usually it's the long ground clip resonating with the probe capacitance, and the board itself is fine.`,
    fix: `Repeat the measurement with the short ground spring next to the signal. Only the ringing that remains is real.`,
  },
  {
    symptom: 'Scope voltages are ten times too small or too large',
    area: 'Measurement',
    causes: `The attenuation switch on the probe and the attenuation setting of the channel disagree.`,
    fix: `Set both to ×10. Then verify on the calibration terminal, which has its amplitude printed next to it.`,
  },
  {
    symptom: 'Logic analyser shows fast random toggling on all channels',
    area: 'Measurement',
    causes: `There's no ground connection between the analyser and the target, or you've left unconnected channels enabled.`,
    fix: `Connect ground first, before any signal. Disable the channels you aren't using.`,
  },
  {
    symptom: 'Protocol decoder reports errors but the device works',
    area: 'Measurement',
    causes: `The sample rate is too low for the bit rate, the decoder parameters are wrong (baud, SPI mode), or the threshold doesn't suit the logic level.`,
    fix: `Use at least 4 samples per bit or clock period, check the decoder parameters, and check the analyser's threshold against the bus voltage.`,
  },
  {
    symptom: 'Serial terminal shows garbage characters',
    area: 'UART',
    causes: `The baud rate is wrong, or a ROM stage is printing at a different rate from the application.`,
    fix: `Measure the shortest pulse and work out the rate from it. Try the neighbouring standard rates as well.`,
  },
  {
    symptom: 'Serial terminal shows nothing',
    area: 'UART',
    causes: `TX is wired to TX, there's no common ground, the wrong port is selected, or the console is on a different UART or on USB.`,
    fix: `First confirm there's activity on the board's TX with a scope or analyser. Then check that it reaches the adapter's RX and that the grounds are joined.`,
  },
];

const refs: Reference[] = [
  {
    org: 'sigrok',
    title: 'PulseView (logic analyser and scope GUI)',
    url: 'https://github.com/sigrokproject/pulseview',
  },
  { org: 'sigrok', title: 'libsigrok (instrument drivers)', url: 'https://github.com/sigrokproject/libsigrok' },
  {
    org: 'NXP',
    title: 'UM10204 I2C-bus specification and user manual',
    url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
    note: `The source for the rise-time and pull-up limits. Not load-tested from this project.`,
  },
];

export default { skills, lessons, labs: [], glossary, troubleshooting, refs } satisfies SectionPart;
