// Electronics lessons 1-6: quantities, circuit laws, signals, passives, diodes, transistors.
import { figTwoLoop, figWaveforms, figFlyback, figReverseProtect, figLowSide, figNpn } from './figures.ts';
import type { Lesson } from '../../core/types.ts';

/* ---------- figures added for quick checks and worked examples ---------- */

const figMeters = `<svg viewBox="0 0 640 255" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="An ammeter in series with a resistor and a voltmeter connected across the resistor">
<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="M80 112V60H222M258 60H540V112M540 148V200H80V148"/>
<path d="M420 60V100l-7 5l14 10l-14 10l14 10l-14 10l14 10l-7 5V200"/>
<circle cx="80" cy="130" r="18" fill="var(--surface)"/>
<circle cx="240" cy="60" r="18" fill="var(--surface)" stroke="var(--sig1)"/>
<circle cx="540" cy="130" r="18" fill="var(--surface)" stroke="var(--sig2)"/>
</g>
<circle cx="420" cy="60" r="3.5" fill="currentColor"/><circle cx="420" cy="200" r="3.5" fill="currentColor"/>
<text x="80" y="127" text-anchor="middle" fill="currentColor">+</text>
<text x="80" y="144" text-anchor="middle" fill="currentColor">−</text>
<text x="54" y="135" text-anchor="end" fill="currentColor">3.3 V</text>
<text x="240" y="65" text-anchor="middle" font-weight="600" fill="var(--sig1)">A</text>
<text x="540" y="135" text-anchor="middle" font-weight="600" fill="var(--sig2)">V</text>
<text x="404" y="135" text-anchor="end" fill="currentColor">R</text>
<text x="240" y="100" text-anchor="middle" fill="var(--sig1)">ammeter in series:</text>
<text x="240" y="120" text-anchor="middle" fill="currentColor">the current flows through it</text>
<text x="630" y="225" text-anchor="end" fill="var(--sig2)">voltmeter in parallel:</text>
<text x="630" y="244" text-anchor="end" fill="currentColor">reads the voltage across R</text>
</svg>`;

const figLoadedDivider = `<svg viewBox="0 0 680 264" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="A 10 kilohm over 10 kilohm divider gives 1.65 V unloaded and 1.10 V with a 10 kilohm load">
<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="M98 40h24M110 40V60l-7 5l14 10l-14 10l14 10l-14 10l14 10l-7 5V150l-7 5l14 10l-14 10l14 10l-14 10l14 10l-7 5V218M98 218h24M103 223h14M108 228h4M110 135H240"/>
<path d="M438 40h24M450 40V60l-7 5l14 10l-14 10l14 10l-14 10l14 10l-7 5V150l-7 5l14 10l-14 10l14 10l-14 10l14 10l-7 5V218M438 218h24M443 223h14M448 228h4M450 135H600"/>
<path stroke="var(--sig3)" d="M560 135V150l-7 5l14 10l-14 10l14 10l-14 10l14 10l-7 5V218M548 218h24M553 223h14M558 228h4"/>
</g>
<circle cx="110" cy="135" r="3.5" fill="currentColor"/><circle cx="450" cy="135" r="3.5" fill="currentColor"/><circle cx="560" cy="135" r="3.5" fill="currentColor"/>
<text x="110" y="30" text-anchor="middle" fill="currentColor">3.3 V</text>
<text x="450" y="30" text-anchor="middle" fill="currentColor">3.3 V</text>
<text x="98" y="95" text-anchor="end" fill="currentColor">R1 10 kΩ</text>
<text x="98" y="185" text-anchor="end" fill="currentColor">R2 10 kΩ</text>
<text x="438" y="95" text-anchor="end" fill="currentColor">R1 10 kΩ</text>
<text x="438" y="185" text-anchor="end" fill="currentColor">R2 10 kΩ</text>
<text x="240" y="127" text-anchor="end" font-weight="600" fill="var(--sig1)">Vout = 1.65 V</text>
<text x="600" y="127" text-anchor="end" font-weight="600" fill="var(--sig1)">Vout = 1.10 V</text>
<text x="574" y="185" fill="var(--sig3)">load 10 kΩ</text>
<text x="110" y="254" text-anchor="middle" fill="var(--muted)">No load</text>
<text x="490" y="254" text-anchor="middle" fill="var(--muted)">With the load: R2 ∥ load = 5 kΩ</text>
</svg>`;

const figRipple = `<svg viewBox="0 0 660 275" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Rectifier output with 12 V peaks, about 1 V of ripple and a 7 V regulator minimum line">
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path stroke="var(--line)" stroke-dasharray="4 5" d="M60 70H640M60 95H640"/>
<path stroke="var(--warn)" stroke-width="2" stroke-dasharray="7 5" d="M60 195H640"/>
<path stroke="currentColor" stroke-width="2" d="M60 50V220H640M80 232v12M220 232v12M80 238H220"/>
<path stroke="var(--sig2)" stroke-width="2.5" d="M80 70L206 95L220 70L346 95L360 70L486 95L500 70L626 95L640 70"/>
<path stroke="currentColor" stroke-width="2" d="M300 99V191M295 106l5 -7l5 7M295 184l5 7l5 -7"/>
</g>
<text x="54" y="75" text-anchor="end" fill="currentColor">12 V</text>
<text x="54" y="100" text-anchor="end" fill="currentColor">11 V</text>
<text x="54" y="200" text-anchor="end" fill="currentColor">7 V</text>
<text x="54" y="225" text-anchor="end" fill="var(--muted)">6 V</text>
<text x="283" y="60" text-anchor="middle" fill="var(--sig2)">ΔV ≈ 1 V</text>
<text x="312" y="150" fill="currentColor">about 4 V of margin</text>
<text x="630" y="186" text-anchor="end" fill="var(--warn)">regulator minimum input, 7 V</text>
<text x="150" y="263" text-anchor="middle" fill="currentColor">10 ms between peaks</text>
<text x="640" y="263" text-anchor="end" fill="var(--muted)">time →</text>
</svg>`;

const figRcCurve = `<svg viewBox="0 0 640 285" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Exponential charging curve of an RC circuit with the 50, 63, 86, 95 and 99 percent points marked">
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path stroke="var(--line)" stroke-dasharray="4 5" d="M70 50H600"/>
<path stroke="currentColor" stroke-width="2" d="M70 40V230H610M170 230v6M270 230v6M370 230v6M470 230v6M570 230v6"/>
<path stroke="var(--sig1)" stroke-width="2.5" d="M70 230L80 212.9L90 197.4L100 183.3L110 170.7L120 159.2L130 148.8L140 139.4L150 130.9L160 123.2L170 116.2L180 109.9L190 104.2L200 99.1L210 94.4L220 90.2L230 86.3L240 82.9L250 79.8L260 76.9L270 74.4L280 72L290 69.9L300 68L310 66.3L320 64.8L330 63.4L340 62.1L350 60.9L360 59.9L370 59L380 58.1L390 57.3L400 56.6L410 56L420 55.4L430 54.9L440 54.5L450 54L460 53.6L470 53.3L480 53L490 52.7L500 52.4L510 52.2L520 52L530 51.8L540 51.6L550 51.5L560 51.3L570 51.2"/>
</g>
<circle cx="139" cy="140" r="4" fill="var(--sig1)"/><circle cx="170" cy="116.2" r="4" fill="var(--sig1)"/><circle cx="270" cy="74.4" r="4" fill="var(--sig1)"/><circle cx="370" cy="59" r="4" fill="var(--sig1)"/><circle cx="570" cy="51.2" r="4" fill="var(--sig1)"/>
<text x="70" y="28" text-anchor="middle" fill="currentColor">Vc</text>
<text x="64" y="55" text-anchor="end" fill="var(--muted)">100 %</text>
<text x="64" y="234" text-anchor="end" fill="var(--muted)">0</text>
<text x="147" y="158" fill="currentColor">50 % at 0.69 τ</text>
<text x="178" y="131" fill="currentColor">63 % at 1 τ</text>
<text x="278" y="91" fill="currentColor">86 % at 2 τ</text>
<text x="378" y="77" fill="currentColor">95 % at 3 τ</text>
<text x="562" y="74" text-anchor="end" fill="currentColor">99 % at 5 τ</text>
<text x="170" y="252" text-anchor="middle" fill="currentColor">τ</text>
<text x="270" y="252" text-anchor="middle" fill="currentColor">2τ</text>
<text x="370" y="252" text-anchor="middle" fill="currentColor">3τ</text>
<text x="470" y="252" text-anchor="middle" fill="currentColor">4τ</text>
<text x="570" y="252" text-anchor="middle" fill="currentColor">5τ</text>
<text x="610" y="275" text-anchor="end" fill="var(--muted)">time →</text>
</svg>`;

const figLedCurve = `<svg viewBox="0 0 640 275" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Current against voltage: a straight line for a resistor and a sharp knee for an LED">
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path stroke="var(--line)" stroke-dasharray="4 4" d="M346 186.5H384M364 112.8H384M346 186.5V231M364 112.8V231"/>
<path stroke="currentColor" stroke-width="2" d="M70 30V220H610M346 231v10M364 231v10M346 236H364M379 186.5h10M379 112.8h10M384 186.5V112.8"/>
<path stroke="var(--sig2)" stroke-width="2.5" d="M70 220L600 60"/>
<path stroke="var(--sig1)" stroke-width="2.5" d="M70 220H298L304 219.4L310 218.3L316 216.6L322 214.1L328 210.5L334 205.3L340 197.6L346 186.5L352 170.4L358 147L364 112.8L370 63.1L372 40"/>
</g>
<text x="78" y="40" fill="currentColor">current</text>
<text x="600" y="94" text-anchor="end" fill="var(--sig2)">resistor</text>
<text x="380" y="48" fill="var(--sig1)">LED</text>
<text x="394" y="156" fill="currentColor">large change in I</text>
<text x="355" y="259" text-anchor="middle" fill="currentColor">small change in V</text>
<text x="610" y="259" text-anchor="end" fill="var(--muted)">voltage across the part →</text>
</svg>`;

const figGateTiming = `<svg viewBox="0 0 700 270" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Timeline of reset, boot and firmware, showing the GPIO undriven and the MOSFET gate floating unless a pull-down holds it low">
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path stroke="var(--line)" stroke-dasharray="4 5" d="M300 25V235M450 25V235M560 25V235"/>
<rect x="150" y="32" width="150" height="28" rx="4" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<rect x="300" y="32" width="150" height="28" rx="4" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<rect x="450" y="32" width="240" height="28" rx="4" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<path stroke="var(--muted)" stroke-width="2" stroke-dasharray="6 5" d="M150 100H450"/>
<path stroke="var(--sig1)" stroke-width="2.5" d="M450 112H560V88H690"/>
<rect x="150" y="141" width="300" height="26" fill="var(--warn)" fill-opacity="0.15" stroke="var(--warn)" stroke-dasharray="5 4"/>
<path stroke="var(--sig2)" stroke-width="2.5" d="M450 167H560V143H690"/>
<path stroke="var(--ok)" stroke-width="2.5" d="M150 222H560V198H690"/>
</g>
<text x="140" y="51" text-anchor="end" fill="currentColor">MCU</text>
<text x="140" y="105" text-anchor="end" fill="currentColor">GPIO pin</text>
<text x="140" y="160" text-anchor="end" fill="currentColor">Gate, no Rpd</text>
<text x="140" y="215" text-anchor="end" fill="currentColor">Gate, with Rpd</text>
<text x="225" y="51" text-anchor="middle" fill="currentColor">reset</text>
<text x="375" y="51" text-anchor="middle" fill="currentColor">boot</text>
<text x="570" y="51" text-anchor="middle" fill="currentColor">firmware runs</text>
<text x="300" y="91" text-anchor="middle" fill="var(--muted)">high-impedance</text>
<text x="300" y="159" text-anchor="middle" fill="currentColor">floating: may sit half-on</text>
<text x="300" y="214" text-anchor="middle" fill="var(--ok)">held low by Rpd</text>
<text x="690" y="258" text-anchor="end" fill="var(--muted)">time →</text>
</svg>`;

export default [
  /* ------------------------------------------------------------------ 1 */
  {
    id: 'elec-vir',
    title: 'Voltage, current, resistance and power',
    minutes: 35,
    summary: `The four quantities that every other lesson builds on, and the one law that ties them together.`,
    skills: ['elec-ohm-calc'],
    blocks: [
      `## Why these four quantities matter

      Here's a puzzle to start with. Connect an LED straight between a board's 3.3 V supply pin and ground, and it
      flashes brightly once and never lights again. Put a small resistor in series with the same LED, and it runs for
      years. What changed?

      The only difference is how much **current** was allowed to flow. To see why that matters, you need four
      quantities: voltage, current, resistance and power. They describe every circuit in this course, and Ohm's law
      links them. Between them they decide how much current flows through a part, how much heat it produces and
      whether it survives.`,

      `## The four quantities, one at a time

      Before the four, there's the thing that moves: **charge**. In a wire it's carried by electrons. You'll rarely
      calculate with charge directly, but the other quantities are all defined from it.

      **Current (I, amperes)** is how fast charge passes a point. One ampere is one coulomb of charge per second.
      Current is a flow *through* a component. It's the same at both ends of a wire or a two-terminal part, because
      charge doesn't pile up inside it: what goes in one end comes out the other.

      **Voltage (V, volts)** is the difference in energy per unit of charge between two points. Notice the words
      "between two points": voltage is always measured *between* two places. When we say "the pin is at 3.3 V", that's
      shorthand for "3.3 V between the pin and the point we agreed to call ground". Voltage is what pushes charge.
      Without a difference in voltage, nothing flows.

      **Resistance (R, ohms)** is how strongly a part opposes current. For a resistor, the ratio of the voltage across
      it to the current through it is constant.

      **Power (P, watts)** is how fast energy is being converted. In a resistor it's converted into heat, and the
      amount is P = V × I.

      A water analogy gives you a first picture. A pressure difference is like voltage, the flow rate is like current,
      and a narrow pipe is like resistance. The analogy stops holding for capacitors, inductors and anything fast, so
      use it only to remember that voltage is *across* and current is *through*.`,

      {
        t: 'figure',
        caption: `The same two words in wiring: an ammeter goes in the current path, so the current flows through it, and a voltmeter connects across a part, between two points.`,
        svg: figMeters,
      },

      {
        t: 'callout',
        kind: 'why',
        md: `One convention to settle before we go on: which way does current flow? **Conventional current** flows from the more positive point to the more negative one. Electrons are negative, so they physically drift the other way. Every schematic, datasheet and formula uses conventional current, so this course does too. The choice makes no difference to any calculation.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'With the black probe on ground, a pin reads 3.3 V. You move the black probe to the 5 V rail and leave the red probe on the pin. What does the meter show now?',
            kind: 'concept',
            choices: [
              {
                t: '−1.7 V',
                ok: true,
                why: `The meter reports the red probe relative to the black one. The pin sits 1.7 V below the 5 V rail, so the reading is 1.7 V and negative.`,
              },
              {
                t: '3.3 V, unchanged',
                why: `A voltage is always between two points. Moving the black probe changes the second point, so the number changes even though the pin itself did not.`,
              },
              {
                t: '+8.3 V',
                why: `Adding the two figures would mean the pin sits above the rail. The pin is lower than the rail, so the difference has the opposite sign and a smaller size.`,
              },
              {
                t: '0 V, no current flows',
                why: `A voltmeter is designed to draw almost no current. It still reports the energy difference per charge between its two probes.`,
              },
            ],
          },
        ],
      },

      `## Ohm's law: the link between voltage, current and resistance

      We said that for a resistor the ratio of voltage to current is constant. Written as a formula, that's Ohm's law:

      **V = I × R**, and so **I = V / R** and **R = V / I**.

      Those are the same law rearranged for whichever quantity you don't know yet. Now combine it with P = V × I and
      you get two more forms that save you a step:

      **P = I² × R** and **P = V² / R**.

      The algebra is the small part. Units matter more. Embedded work lives in milliamps and kilohms, so here's a
      useful habit: volts divided by kilohms gives milliamps directly (3.3 V / 10 kΩ = 0.33 mA), and volts times
      milliamps gives milliwatts.

      | Prefix | Factor | Example |
      |---|---|---|
      | M (mega) | 1 000 000 | 1 MΩ pull-down |
      | k (kilo) | 1 000 | 10 kΩ pull-up |
      | m (milli) | 0.001 | 20 mA LED current |
      | µ (micro) | 0.000 001 | 10 µA sleep current |
      | n (nano) | 0.000 000 001 | 100 nF capacitor |
      | p (pico) | 0.000 000 000 001 | 20 pF pin capacitance |`,

      `## What this looks like on real hardware

      Here's where each of these quantities shows up on a board.

      - A microcontroller GPIO is a voltage source with limits. Its datasheet gives the maximum current one pin may
        source or sink, and a total for the whole chip. You'll find those limits in the "absolute maximum ratings" and
        "DC characteristics" tables. Going over them doesn't trip a fuse. It damages the output transistors, sometimes
        slowly and sometimes quickly.
      - A resistor has a **power rating** as well as a value. The common through-hole size is rated 0.25 W. A small
        surface-mount 0603 part is typically around 0.1 W. If the resistor has to dissipate more than its rating, it
        overheats.
      - Wires, connectors, breadboard contacts and USB cables all have a small resistance of their own. At milliamps
        you can't see its effect. At an amp you can.`,

      {
        t: 'callout',
        kind: 'safe',
        md: `**Work out the current before you connect anything.** A GPIO has no fuse, and an overload doesn't announce itself: the output transistors degrade while the circuit may still appear to work. Before you connect a resistor, LED or load to a pin or a supply, do the I = V / R sum, compare the result with the pin limits in the datasheet's absolute maximum ratings and DC characteristics, and check the resistor's power against half its rating. When you measure, leave the meter on a voltage range unless you mean to measure current. On its current range a meter is close to a short circuit, so touching its probes across a pin or a supply drives a large current through the meter and through whatever feeds it.`,
      },

      `## Worked example: the same rail with two different resistors

      Let's put numbers on this. A 3.3 V rail feeds a 10 kΩ resistor to ground.

      - First the current: I = V / R = 3.3 V / 10 kΩ = 0.33 mA.
      - Then the power: P = V × I = 3.3 V × 0.33 mA ≈ 1.1 mW. A 0.25 W resistor doesn't notice that.

      Now replace the 10 kΩ with 10 Ω and do the same two steps:

      - Current: 3.3 V / 10 Ω = 330 mA.
      - Power: 3.3 V × 0.33 A ≈ 1.1 W. A 0.25 W resistor is now running at more than four times its rating, and it
        will scorch.

      The voltage is the same and the formula is the same. The resistance went down by three orders of magnitude, so
      the current and the heat went up by three orders of magnitude.`,

      {
        t: 'check',
        questions: [
          {
            q: 'A 47 Ω resistor rated 0.25 W is connected across a 3.3 V rail. Does it stay below half its rating, as good practice asks?',
            kind: 'circuit',
            choices: [
              {
                t: 'No, it dissipates about 0.23 W',
                ok: true,
                why: `P = V² / R = 3.3² / 47 ≈ 0.23 W, which is over 90 % of the 0.25 W rating. You'd need a 0.5 W part or a larger resistance.`,
              },
              {
                t: 'Yes, it draws only about 70 mA',
                why: `About 70 mA is the current. The rating is in watts, so you still have to multiply by the voltage before you compare.`,
              },
              {
                t: 'Yes, it dissipates about 23 mW',
                why: `This is a factor of ten too small. Check the decimal point: 3.3² is 10.89, and 10.89 / 47 is about 0.23.`,
              },
              {
                t: 'No, 3.3 V needs at least 100 Ω',
                why: `No minimum resistance belongs to a voltage. What matters is the power the part has to dissipate compared with its rating.`,
              },
            ],
          },
        ],
      },

      {
        t: 'worked',
        title: 'Is this test resistor overloading the pin?',
        problem: `You want to watch a 3.3 V GPIO change state on a meter, and the test circuit connects a **100 Ω** resistor from the pin to ground. Assume the datasheet allows **20 mA** from one pin (an assumed figure for this example; use your own chip's). Is the pin within its limit when it drives high, and what resistance keeps the current at or below **10 mA**, half that limit?`,
        steps: [
          {
            ask: 'What current does the pin have to source when it drives high?',
            md: `The whole 3.3 V is across the resistor, so I = V / R = 3.3 V / 100 Ω = **33 mA**.`,
          },
          {
            ask: 'How does that compare with the 20 mA limit?',
            md: `33 mA is 1.65 times the limit. The pin's output voltage would sag, and its output transistors would be stressed beyond what the datasheet allows, every time the pin went high.`,
          },
          {
            ask: 'What is the smallest resistance that keeps the current at or below 10 mA?',
            md: `R = V / I = 3.3 V / 10 mA = **330 Ω**. Anything at or above 330 Ω keeps the pin at half its limit or less.`,
          },
          {
            ask: 'Does this test need that much current at all?',
            md: `No. A voltmeter draws almost nothing, so the resistor only has to give the pin something to drive. With 10 kΩ the current is 3.3 V / 10 kΩ = 0.33 mA, far inside any pin limit.`,
          },
        ],
        takeaway: `I = V / R tells you what a pin must supply, and R = V / I gives the smallest resistance that keeps it inside the limit you chose. Do both sums before the part goes on the board, and prefer the largest resistance that still does the job.`,
      },

      {
        t: 'predict',
        q: `A resistor is connected across a supply. You double the supply voltage and change nothing else. What happens to the power dissipated in the resistor?`,
        choices: [
          {
            t: 'It doubles',
            why: `The voltage did double. But the current through a fixed resistor rises with the voltage as well, and power depends on both of them.`,
          },
          {
            t: 'It becomes four times larger',
            ok: true,
            why: `Yes. The current doubles along with the voltage, and P = V × I, so the product goes up fourfold.`,
          },
          {
            t: 'It stays the same, because the resistance did not change',
            why: `Resistance sets the ratio of V to I. It doesn't set the power. With more voltage across the same resistance, more current flows.`,
          },
        ],
        reveal: `P = V² / R, so power goes with the **square** of the voltage. That's why a part that's comfortable on 3.3 V can overheat on 5 V (2.3 times the power). It's also why running a 5 V relay coil from 12 V destroys it (5.8 times the power).`,
      },

      {
        t: 'widget',
        name: 'ohms-law',
        props: { v: 3.3, r: 220 },
        caption: `Change V and R, and watch the current. Compare the power with the resistor's rating. Then find the smallest resistance that a 0.25 W resistor survives on 5 V.`,
      },

      {
        t: 'exercise',
        prompt: `A 220 Ω resistor is connected between a 3.3 V rail and ground. How much power does it dissipate, in milliwatts?`,
        hints: [
          `There are two routes. You can find the current first (I = V / R), or you can use the form of the power equation that only needs V and R.`,
          `Use P = V² / R. Keep the values in volts and ohms, and the result comes out in watts.`,
        ],
        solution: `Going through the current first: I = 3.3 V / 220 Ω = 15 mA, and then P = 3.3 V × 15 mA = **49.5 mW**. Or directly: 3.3² / 220 = 10.89 / 220 = 0.0495 W. That's a fifth of a 0.25 W rating, so the resistor runs cool.`,
        answer: { type: 'number', value: 49.5, tol: 1, unit: 'mW' },
      },

      {
        t: 'worked',
        title: 'Choosing a resistor as a test load for a 5 V supply',
        problem: `You want to check that a 5 V USB supply holds its voltage at about **100 mA**, using a resistor as the load. The values you have near the calculation are **47 Ω** and **56 Ω**, each in **0.25 W**, **0.5 W** and **1 W** ratings. Keep the current at or below 100 mA, and keep the resistor at or below half its power rating.`,
        steps: [
          {
            ask: 'What resistance draws exactly 100 mA from 5 V?',
            md: `R = V / I = 5 V / 0.1 A = **50 Ω**. That isn't one of the values you have, so you pick a neighbour.`,
          },
          {
            ask: 'Which of the two values keeps the current at or below 100 mA?',
            md: `47 Ω draws 5 / 47 = 106 mA, which is over. 56 Ω draws 5 / 56 = **89 mA**, which is under. For a current limit you go to the larger value: 56 Ω.`,
          },
          {
            ask: 'How much power does the 56 Ω resistor dissipate?',
            md: `P = V² / R = 25 / 56 = **0.45 W**.`,
          },
          {
            ask: 'Which power rating keeps it at or below half?',
            md: `0.25 W: the part would run at 1.8 times its rating and scorch. 0.5 W: 89 % of its rating, very hot. 1 W: 45 % of its rating, which meets the rule. Fit the **1 W** part.`,
          },
        ],
        takeaway: `Current first, then power, then a rating with margin. A resistor of the right value but the wrong power rating fails as surely as a wrong value. Even at 1 W this part runs warm, so keep it clear of anything that can melt, and disconnect it once you've taken the reading.`,
      },

      {
        t: 'callout',
        kind: 'mistake',
        md: `**Treating current as something a supply "pushes" at its rated value.** A 5 V, 2 A adapter doesn't force 2 A into your board. It holds 5 V and *can* deliver up to 2 A. The load decides how much current flows, and Ohm's law tells you how much that is. So a supply with a bigger current rating at the correct voltage is safe. A supply at the wrong *voltage* is not.`,
      },

      `## Harder application: the cable that browns out a board

      Earlier we said a cable's resistance is invisible at milliamps and not at an amp. Here's a case where it
      matters. A development board draws 500 mA peaks from a USB port through a thin 2 m cable. Each of the cable's
      two power conductors (5 V and ground) measures 0.25 Ω.

      The current flows out through one conductor and back through the other. It passes through both, so the
      resistance in the loop is 0.5 Ω.`,

      {
        t: 'exercise',
        prompt: `With 0.5 Ω of total cable resistance and a 500 mA peak, how many volts are lost in the cable? The port supplies exactly 5.00 V.`,
        hints: [
          `Think of the cable as a resistor in series with the board. The same current flows through both.`,
          `Use V = I × R, with I in amps.`,
        ],
        solution: `V lost = 0.5 A × 0.5 Ω = **0.25 V**. So the board sees 4.75 V during the peak and 5.00 V when it's idle, and the regulator on the board must still work from 4.75 V. A cheaper cable with 1 Ω of loop resistance would leave 4.5 V. Why does that matter? A linear regulator needs its input to stay above its output by some headroom (its "dropout", covered in the power lesson). For older 3.3 V parts that headroom is a volt or more, so 4.5 V is at or below their limit. This is one of the most common reasons a board "resets when Wi-Fi starts": the fault is in the cable, and the code is fine.`,
        answer: { type: 'number', value: 0.25, tol: 0.01, unit: 'V' },
      },

      {
        t: 'check',
        questions: [
          {
            q: 'The same board (500 mA peaks, 5.00 V port) gets a shorter, thicker cable whose loop resistance is 0.2 Ω. What does the board see during a peak?',
            kind: 'circuit',
            choices: [
              {
                t: '4.90 V',
                ok: true,
                why: `The loss is 0.5 A × 0.2 Ω = 0.1 V, so the board sees 5.00 − 0.10 = 4.90 V. Less loop resistance means less voltage lost in the cable.`,
              },
              {
                t: '4.75 V',
                why: `That was the result with the old 0.5 Ω loop. The voltage lost scales with the cable's resistance, so a better cable loses less.`,
              },
              {
                t: '4.95 V',
                why: `This uses half the loop resistance. The 0.2 Ω figure already includes both conductors, so it goes into V = I × R as it is.`,
              },
              {
                t: '5.00 V, no drop',
                why: `Any cable with resistance drops some voltage when current flows through it. The drop is small here, but it isn't zero.`,
              },
            ],
          },
        ],
      },

      {
        t: 'refs',
        items: [
          {
            title: 'NIST: SI units and prefixes',
            url: 'https://www.nist.gov/pml/owm/metric-si/si-units',
            note: 'definitions of the ampere, volt, ohm and watt',
          },
          {
            title: "Texas Instruments: Analog Engineer's Pocket Reference",
            url: 'https://www.ti.com/seclit/eb/slyw038c/slyw038c.pdf',
            note: 'compact formula reference, standard resistor values, PCB trace resistance',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A multimeter probe on a pin shows 3.3 V. What does this number describe?',
        kind: 'concept',
        choices: [
          {
            t: 'An energy difference per charge between the pin and the other probe',
            ok: true,
            why: `Voltage always exists between two points, so the reading depends on where the black probe sits.`,
          },
          {
            t: 'How much charge is stored on the pin at the moment the probe touches it',
            why: `Stored charge is measured in coulombs, and how much there is depends on capacitance. A meter on the volts range doesn't report it.`,
          },
          {
            t: 'How much current the pin is delivering to the rest of the circuit',
            why: `Current is a flow through a path. A pin can sit at 3.3 V while it delivers no current at all.`,
          },
        ],
      },
      {
        q: 'A 5 V supply is connected across a 100 Ω, 0.25 W resistor. What happens?',
        kind: 'circuit',
        choices: [
          {
            t: 'It dissipates 0.25 W, exactly at its rating, and runs hot',
            ok: true,
            why: `P = 5² / 100 = 0.25 W. A resistor running at its rating is very hot to touch, which is why good practice is to stay below half.`,
          },
          {
            t: 'It dissipates 50 mW and stays cool',
            why: `50 mA is the current here. To get power you still have to multiply the voltage in.`,
          },
          {
            t: 'Nothing flows because 100 Ω is too large for 5 V',
            why: `Any finite resistance lets current flow in proportion to the voltage. 100 Ω at 5 V passes a substantial 50 mA.`,
          },
        ],
      },
      {
        q: 'You replace a 1 A phone charger with a 3 A charger of the same voltage to power a board that draws 0.3 A. What current flows?',
        kind: 'concept',
        choices: [
          {
            t: '0.3 A, the same as before',
            ok: true,
            why: `The load sets the current. The rating only tells you how much the supply is able to deliver while it holds its voltage.`,
          },
          {
            t: '3 A, which may damage the board',
            why: `A voltage source doesn't force its rated current into a load. Only the voltage and the load resistance decide the current.`,
          },
          {
            t: '1 A, the average of the old supply',
            why: `Once the previous supply is removed, it has no influence on the circuit.`,
          },
        ],
      },
      {
        q: 'Which change makes a resistor run hottest?',
        kind: 'concept',
        choices: [
          {
            t: 'Doubling the voltage across it',
            ok: true,
            why: `Power rises with the square of the voltage, so this gives you four times the heat.`,
          },
          {
            t: 'Doubling its resistance at the same voltage',
            why: `More resistance at a fixed voltage means less current, so the power falls.`,
          },
          {
            t: 'Moving it to the ground side of the load instead of the supply side',
            why: `In a series path the same current flows through the resistor wherever it sits, so the heat doesn't change.`,
          },
        ],
      },
      {
        q: 'A sensor draws 2 mA from a 3.3 V rail. Treated as a resistor, what resistance does it present?',
        kind: 'circuit',
        choices: [
          {
            t: '1.65 kΩ',
            ok: true,
            why: `R = V / I = 3.3 V / 2 mA = 1.65 kΩ. Volts divided by milliamps gives kilohms.`,
          },
          {
            t: '6.6 Ω',
            why: `This multiplies voltage by current. That gives power in milliwatts, which isn't a resistance.`,
          },
          { t: '0.6 Ω', why: `This divides current by voltage, which gives the inverse of resistance.` },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ 2 */
  {
    id: 'elec-kirchhoff',
    title: "Kirchhoff's laws, series and parallel circuits",
    minutes: 45,
    summary: `Two bookkeeping rules that let you solve any resistor network, and the shortcuts you get from them.`,
    skills: ['elec-kirchhoff', 'elec-series-parallel', 'elec-divider'],
    blocks: [
      `## Why you need laws for the whole circuit

      Suppose you design a divider to feed 1.65 V from a sensor output to an ADC pin. You build it, every resistor is
      the value you intended, and the pin measures 1.2 V. The divider formula you used is correct. It's only correct,
      though, for a circuit with nothing else connected to it.

      Ohm's law describes a single part. To handle cases like this one you need laws that describe how parts are
      connected, and that's what Kirchhoff's two laws do. Together with Ohm's law they predict the voltages and
      currents in any arrangement of resistors and sources, including the cases where a shortcut formula stops
      applying.`,

      `## The two conservation laws

      Both laws say that something is conserved. The first is about charge.

      **Kirchhoff's current law (KCL):** the currents flowing into a node add up to the currents flowing out. A
      **node** is any point where parts join. Charge doesn't accumulate in a junction, so whatever arrives must leave.

      The second is about energy.

      **Kirchhoff's voltage law (KVL):** if you go round any closed loop, the voltage rises and drops add up to zero.
      Remember that voltage is energy per charge. A charge that returns to its starting point has the energy it
      started with, so everything it gained on the way round it must also have lost.

      Ohm's law describes one part, and KCL and KVL describe how parts are connected. With those three you can solve
      any network of resistors and sources.`,

      {
        t: 'check',
        questions: [
          {
            q: 'A node has exactly three connections. You measure 2 mA flowing in on one and 5 mA flowing in on another. The meter on the third reads 3 mA flowing out. What should you conclude?',
            kind: 'circuit',
            choices: [
              {
                t: 'A reading is wrong or a path is missing',
                ok: true,
                why: `KCL says 7 mA must leave. A 4 mA gap means a measurement error or a path you haven't counted, such as a pin's protection diode or a part you didn't notice.`,
              },
              {
                t: 'The node stores the remaining 4 mA',
                why: `Charge doesn't accumulate in a junction. Whatever arrives at a node leaves it at the same moment.`,
              },
              {
                t: 'Resistor tolerance explains the 4 mA gap',
                why: `Tolerance changes how currents divide between branches. It can't stop the currents at a node from balancing, because KCL holds whatever the part values are.`,
              },
            ],
          },
        ],
      },

      `## Parts in series share one current

      Parts are in **series** when the same current has to flow through each of them in turn, with no branch between
      them. Three things follow.

      - The current is identical in every part. KCL tells you why: it has nowhere else to go.
      - The voltages add up to the source voltage. That's KVL.
      - The resistances add: R total = R1 + R2 + …

      Because the current is the same everywhere, the largest resistor takes the largest share of the voltage.

      ## Parts in parallel share one voltage

      Parts are in **parallel** when both ends of each one are joined to the same two nodes. This is the mirror image
      of series.

      - The voltage is identical across every part.
      - The currents add. That's KCL again.
      - The conductances add: 1 / R total = 1 / R1 + 1 / R2 + … For two resistors, that works out to
        R total = R1 × R2 / (R1 + R2).

      A parallel combination always comes out smaller than its smallest member, because every extra branch is one
      more path for current. Two equal resistors in parallel give half the value. A very large resistor in parallel
      with a small one barely changes it.`,

      {
        t: 'widget',
        name: 'series-parallel',
        caption: `Build a series pair, then a parallel pair, then a mix of the two. Before you press anything, predict which resistor carries the most current and which one has the largest voltage drop.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A 1 kΩ and a 2.2 kΩ resistor are in series across 3.3 V. Which one has the larger voltage across it, and roughly how much?',
            kind: 'circuit',
            choices: [
              {
                t: 'The 2.2 kΩ, about 2.27 V',
                ok: true,
                why: `The current is 3.3 V / 3.2 kΩ ≈ 1.03 mA in both, and 1.03 mA × 2.2 kΩ ≈ 2.27 V. In series, the larger resistor takes the larger share.`,
              },
              {
                t: 'The 1 kΩ, about 2.27 V',
                why: `Current doesn't favour one part of a series chain: it's the same in both. The larger resistor needs more voltage to carry that same current.`,
              },
              {
                t: 'Neither; each has 1.65 V',
                why: `Equal shares only happen with equal resistors. Here the values are in the ratio 1 to 2.2, and the voltages split in that ratio.`,
              },
              {
                t: 'The 2.2 kΩ, the full 3.3 V',
                why: `The full supply appears across one part only when the other has no resistance. KVL makes the two drops add up to 3.3 V.`,
              },
            ],
          },
        ],
      },

      {
        t: 'worked',
        title: 'Three modules, three pull-ups on one line',
        problem: `Three plug-in modules share one signal line, and each module has its own **4.7 kΩ** resistor from the line to **3.3 V**. Whichever pin drives the line low has to sink the current through all of them. Suppose you've decided to keep that current at or below **3 mA** (an assumed figure for this example; take the real limit from the datasheets). Is that met, and how many modules can share the line before it isn't?`,
        steps: [
          {
            ask: 'How are the three resistors connected to each other?',
            md: `Each one runs from the same line to the same 3.3 V rail. Both ends of every resistor sit on the same two nodes, so they're in **parallel**.`,
          },
          {
            ask: 'What is their combined resistance?',
            md: `For equal resistors in parallel, divide by the count: 4.7 kΩ / 3 = **1.57 kΩ**. With conductances: 3 × (1 / 4.7 kΩ) = 0.638 per kΩ, and 1 / 0.638 = 1.57 kΩ.`,
          },
          {
            ask: 'What current must the pin sink while it holds the line low?',
            md: `The pin holds the line near 0 V, so the full 3.3 V is across the combination: 3.3 V / 1.57 kΩ = **2.1 mA**. That's under 3 mA.`,
          },
          {
            ask: 'How many modules fit under the 3 mA limit?',
            md: `Each module adds 3.3 V / 4.7 kΩ = 0.70 mA. Four modules give 2.8 mA, which still fits. Five give 3.5 mA, which doesn't. Before a fifth module goes on, you'd remove the pull-ups from some of them so that fewer stay in parallel.`,
          },
        ],
        takeaway: `Resistors that each look harmless add up in parallel, and the driver carries the total. Before you add another board to a shared line, count every resistor on that line and check the total current against the driver's limit.`,
      },

      `## The voltage divider, and what a load does to it

      Now we can look at the circuit from the start of the lesson. A **voltage divider** is two resistors in series
      across a supply, with the output taken from the middle. The same current, I = Vin / (R1 + R2), flows through
      both resistors, so the voltage across the bottom one is

      **Vout = Vin × R2 / (R1 + R2)**

      That formula assumes all of the current through R1 carries on through R2. So what happens when you connect a
      load to the output? Some of the current takes the other branch. The load is in parallel with R2, which makes R2
      effectively smaller, and Vout drops.`,

      {
        t: 'predict',
        q: `A divider made from two 10 kΩ resistors across 3.3 V gives 1.65 V. You connect a 10 kΩ load from the output to ground. What does the output become?`,
        choices: [
          {
            t: 'Still 1.65 V; the load only draws current',
            why: `Drawing current is exactly what changes it. That current flows through R1 and adds to the voltage dropped there.`,
          },
          {
            t: '1.10 V',
            ok: true,
            why: `Yes. The load in parallel with the lower 10 kΩ makes 5 kΩ, so the divider is now 10 kΩ over 5 kΩ, and the output is one third of 3.3 V.`,
          },
          {
            t: '0.83 V',
            why: `That would be half of the unloaded output. The load doesn't halve the voltage. It halves the lower resistance, and the ratio changes by less than that.`,
          },
        ],
        reveal: `Start with the lower leg: 10 kΩ ∥ 10 kΩ = 5 kΩ. Then Vout = 3.3 × 5 / (10 + 5) = 1.10 V. As a rule of thumb, a divider holds its ratio only if the load resistance is at least ten times the divider's lower resistor, and a hundred times is better. This is what caused the low reading in the example at the start of this lesson.`,
      },

      {
        t: 'figure',
        caption: `The divider from the prediction, before and after the 10 kΩ load is connected. The load sits in parallel with R2, so the lower leg becomes 5 kΩ and the output falls to a third of 3.3 V.`,
        svg: figLoadedDivider,
      },

      {
        t: 'widget',
        name: 'voltage-divider',
        props: { challenge: 'loaded' },
        caption: `Here is the same effect with different numbers: a 10 kΩ / 10 kΩ divider from 5 V, loaded by 4.7 kΩ. Before you move a slider, calculate the loaded output yourself (work out R2 ∥ load first). Then make the divider hold 2.5 V with the load connected.`,
      },

      {
        t: 'worked',
        title: 'A divider that lets a 3.3 V input read a 12 V battery',
        problem: `A battery normally sits at **12 V** but can rise to **13 V**. You want to read it on an input that must stay at or below **3.3 V**. The divider is **R1 = 30 kΩ** (top) and **R2 = 10 kΩ** (bottom), and the input it feeds behaves like **100 kΩ** to ground. Find the output at 12 V without and with the load, check the highest output the pin can see, and find the current the divider takes from the battery.`,
        steps: [
          {
            ask: 'What is the unloaded output at 12 V?',
            md: `Vout = 12 × 10 / (30 + 10) = **3.00 V**. The divider divides by four.`,
          },
          {
            ask: 'Is a 100 kΩ input a light enough load?',
            md: `The rule of thumb wants the load at least ten times the lower resistor. 100 kΩ is exactly ten times 10 kΩ, so it's at the edge. Work it out: R2 ∥ load = 10 × 100 / 110 = 9.09 kΩ, and Vout = 12 × 9.09 / (30 + 9.09) = **2.79 V**, about 7 % below the unloaded value.`,
          },
          {
            ask: 'At 13 V, can the output reach the 3.3 V limit?',
            md: `The highest output is the unloaded one, because a load to ground can only pull the node down. 13 × 10 / 40 = **3.25 V**. That's under 3.3 V, with only 50 mV to spare.`,
          },
          {
            ask: 'How much current does the divider draw from the battery?',
            md: `12 V / 40 kΩ = **0.3 mA**, continuously, including while the rest of the device sleeps.`,
          },
        ],
        takeaway: `The loaded value is what you will read, so calibrate against it. The unloaded value at the highest input is what the pin has to survive, so check it against the datasheet's input limits before the divider touches the pin. A 50 mV margin is thin: a slightly larger R1 would buy more.`,
      },

      `## Worked example: two sources, two loops

      Series and parallel rules can't reduce this next circuit on their own, because it has two sources. It's also a
      realistic one. A 5 V output is connected through a 1 kΩ series resistor to a node. That node already has a 1 kΩ
      resistor up to a 3.3 V rail (a "pull-up"; a later lesson covers why it's there), and a 10 kΩ load to ground.`,

      {
        t: 'figure',
        svg: figTwoLoop,
        caption: `Two sources feed node A through R1 and R3. The current directions are assumed. If an assumption is wrong, the arithmetic will tell us.`,
      },

      `**Step 1: name the unknowns and pick directions.** Call the voltage at node A "VA". We have to guess which way
      each current flows, so let's assume I1 flows from V1 into A, I3 flows from V2 into A, and I2 flows from A down to
      ground. If a guess is wrong, the answer comes out negative, which is fine.

      **Step 2: use KVL round each loop to write each current in terms of VA.** Going round a loop, the source's rise
      minus the resistor's drop minus VA must come to zero.

      - Loop 1 (V1, R1, R2): 5 − I1·R1 − VA = 0, so I1 = (5 − VA) / 1 kΩ
      - Loop 2 (V2, R3, R2): 3.3 − I3·R3 − VA = 0, so I3 = (3.3 − VA) / 1 kΩ
      - Across R2: I2 = VA / 10 kΩ

      **Step 3: apply KCL at node A.** What flows in equals what flows out: I1 + I3 = I2. Substituting the three
      expressions from step 2 leaves one equation with one unknown.

      (5 − VA) / 1 + (3.3 − VA) / 1 = VA / 10 (working in volts, kilohms and milliamps)

      8.3 − 2·VA = 0.1·VA, so VA = 8.3 / 2.1 = **3.95 V**

      **Step 4: substitute VA back in to get the currents.**

      - I1 = (5 − 3.95) / 1 kΩ = **1.05 mA**
      - I3 = (3.3 − 3.95) / 1 kΩ = **−0.65 mA**
      - I2 = 3.95 / 10 kΩ = **0.40 mA**

      Check KCL: 1.05 − 0.65 = 0.40. It balances.

      **Step 5: read the result.** I3 came out negative, so the direction we assumed was wrong: 0.65 mA flows *out of*
      node A, through R3, *into* the 3.3 V supply. The 5 V source is pushing current backwards into the 3.3 V rail.

      The node itself sits at 3.95 V, well above 3.3 V. If node A were a 3.3 V microcontroller pin, it would be over
      its supply voltage. You couldn't have seen that from the divider formula.`,

      {
        t: 'callout',
        kind: 'mistake',
        md: `**Using the divider formula on a circuit that isn't a plain divider.** The formula is a special case of KVL and KCL, for exactly two resistors, one source and no load. If anything else touches the middle node (a load, a pull-up, a pin's protection diode, a second source), go back to KCL at that node.`,
      },

      {
        t: 'callout',
        kind: 'safe',
        md: `**Joining two circuits that run from different rails.** The worked example shows a node ending up 0.65 V above the 3.3 V rail with nothing visibly wrong in the wiring. Before you connect a signal between circuits on different supplies, do the KCL at the joining node on paper. Then, with both circuits powered and sharing a ground but the link not yet made, measure the voltage at the sending end. If it's above the receiving chip's supply, don't make the connection: that link needs a proper level shifter (see the lesson on logic levels).`,
      },

      {
        t: 'exercise',
        prompt: `A 1 kΩ resistor is in series with a parallel pair (2.2 kΩ and 3.3 kΩ). The whole chain is across 5 V. What is the voltage across the parallel pair?`,
        hints: [
          `Start by reducing the parallel pair to one equivalent resistor.`,
          `2.2 kΩ ∥ 3.3 kΩ = (2.2 × 3.3) / (2.2 + 3.3) kΩ.`,
          `What you have now is a two-resistor divider: 1 kΩ on top, and the equivalent resistor below.`,
        ],
        solution: `First the parallel pair: 7.26 / 5.5 = 1.32 kΩ. Add the series resistor for the total: 2.32 kΩ. The current is 5 / 2.32 kΩ = 2.155 mA. The voltage across the pair is then 2.155 mA × 1.32 kΩ = **2.84 V** (or, as a divider, 5 × 1.32 / 2.32). Check it with KVL: the 1 kΩ drops 2.155 V, and 2.155 + 2.845 = 5.`,
        answer: { type: 'number', value: 2.845, tol: 0.03, unit: 'V' },
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Design choice: how stiff should a divider be?',
        md: `Low resistor values (1 kΩ and below) make the output hold up against loads, but they waste current all the time: 3.3 V across 2 kΩ is 1.65 mA, and that matters on a battery. High values (1 MΩ) waste almost nothing, but the output sags under any load and picks up noise. For signals going into a high-impedance input, 10 kΩ to 100 kΩ is the usual compromise. For anything that must deliver real current, don't use a divider at all. Use a regulator.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A battery device needs half of 3.3 V at a high-impedance ADC input, and every microamp of standing current counts. Which divider fits best?',
            kind: 'circuit',
            choices: [
              {
                t: '47 kΩ over 47 kΩ',
                ok: true,
                why: `It draws 3.3 V / 94 kΩ ≈ 35 µA and sits in the usual 10 kΩ to 100 kΩ range for a high-impedance input, so it holds its ratio without wasting much.`,
              },
              {
                t: '1 kΩ over 1 kΩ',
                why: `This holds up well against loads, but it draws 1.65 mA all the time, which drains a battery for no benefit here.`,
              },
              {
                t: '10 MΩ over 10 MΩ',
                why: `This wastes almost nothing, but even a high-impedance input and stray leakage are a heavy load on it, and it picks up noise.`,
              },
              {
                t: '100 Ω over 100 Ω',
                why: `This draws 16.5 mA continuously and dissipates about 54 mW, far more than a measurement needs.`,
              },
            ],
          },
        ],
      },

      `## Harder application: choosing R1 so nothing flows in R3

      Go back to the two-loop circuit. R1 is there to protect the 3.3 V side, and we saw that with 1 kΩ it doesn't
      manage it. In this exercise only R1 may change.`,

      {
        t: 'exercise',
        prompt: `Keeping V1 = 5 V, V2 = 3.3 V, R3 = 1 kΩ and R2 = 10 kΩ, what value of R1 (in kΩ) makes node A sit at exactly 3.3 V, so that no current flows in R3 in either direction?`,
        hints: [
          `If VA = 3.3 V, there is no voltage across R3, so I3 = 0.`,
          `With I3 gone, KCL at A says I1 = I2. You can work out I2 from VA and R2.`,
          `I1 = (5 − 3.3) / R1 must equal 3.3 V / 10 kΩ.`,
        ],
        solution: `I2 = 3.3 V / 10 kΩ = 0.33 mA. With I3 = 0, I1 must also be 0.33 mA. So R1 = (5 − 3.3) V / 0.33 mA = **5.15 kΩ**. Notice what happened: with no current in R3, the circuit is a plain divider of R1 over R2, and 5 × 10 / (5.15 + 10) = 3.3 V. A real design wouldn't rely on this balance. It would use a proper level shifter (see the lesson on logic levels).`,
        answer: { type: 'number', value: 5.15, tol: 0.08, unit: 'kΩ' },
      },

      {
        t: 'refs',
        items: [
          {
            title: 'MIT OpenCourseWare 6.002: Circuits and Electronics',
            url: 'https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/',
            note: 'lectures 2-3 cover KCL, KVL and the node method used here',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Three resistors meet at a node. 4 mA flows in through the first and 1.5 mA flows in through the second. What flows in the third?',
        kind: 'circuit',
        choices: [
          {
            t: '5.5 mA, out of the node',
            ok: true,
            why: `This is KCL: what flows in must flow out. Both known currents arrive, so the third has to carry their sum away.`,
          },
          {
            t: '2.5 mA, out of the node',
            why: `Subtracting would be right if one of the known currents were leaving the node. Both of them arrive.`,
          },
          {
            t: 'It depends on the third resistor value',
            why: `The resistor value sets the voltage needed to carry the current. The current itself is fixed by charge conservation at the node.`,
          },
        ],
      },
      {
        q: 'A 100 Ω and a 100 kΩ resistor are in parallel. The combination is approximately:',
        kind: 'circuit',
        choices: [
          {
            t: '99.9 Ω',
            ok: true,
            why: `A parallel combination is always below its smallest member. A branch a thousand times larger carries only a thousandth of the current.`,
          },
          {
            t: '50 kΩ',
            why: `Halving only applies to two equal resistors. Here nearly all the current takes the small branch.`,
          },
          {
            t: '100.1 kΩ',
            why: `Adding the values is the series rule. In parallel, an extra path can only make it easier for current to flow.`,
          },
        ],
      },
      {
        q: 'Two LEDs with their own resistors are wired in parallel across 5 V. One LED fails open. The other:',
        kind: 'circuit',
        choices: [
          {
            t: 'Stays lit at the same brightness',
            ok: true,
            why: `Each parallel branch has the full supply voltage across it whatever the others do, assuming the supply holds its voltage.`,
          },
          {
            t: 'Goes out, because the circuit is broken',
            why: `That's how a series string behaves, where one open part interrupts the only path.`,
          },
          {
            t: 'Gets twice as bright, because it now takes all the current',
            why: `The supply fixes the voltage. It doesn't fix the total current. The surviving branch draws what its own resistor allows.`,
          },
        ],
      },
      {
        q: 'You solve a circuit and one branch current comes out as −2 mA. What does it mean?',
        kind: 'concept',
        choices: [
          {
            t: 'The current is 2 mA in the opposite direction to the one you assumed',
            ok: true,
            why: `The sign is relative to the arrow you drew. The magnitude and all your other results are still valid.`,
          },
          {
            t: 'You made an arithmetic error; currents cannot be negative',
            why: `A negative result is a normal outcome of guessing a direction. Check KCL before you assume you made a mistake.`,
          },
          {
            t: 'The branch is absorbing power instead of dissipating it',
            why: `A resistor dissipates power whichever way the current flows, because power goes with the square of the current.`,
          },
        ],
      },
      {
        q: 'A 100 kΩ / 100 kΩ divider from 3.3 V feeds a circuit whose input resistance is 100 kΩ. The measured output is closest to:',
        kind: 'circuit',
        choices: [
          {
            t: '1.1 V',
            ok: true,
            why: `The input resistance sits in parallel with the lower resistor, which gives 50 kΩ. Then 3.3 × 50 / 150 = 1.1 V.`,
          },
          {
            t: '1.65 V',
            why: `This is the unloaded value. An input resistance equal to the divider resistance is a heavy load.`,
          },
          {
            t: '2.2 V',
            why: `You'd get this if the load were in parallel with the upper resistor instead of the lower one.`,
          },
        ],
      },
      {
        q: 'Going clockwise round a loop you pass a 5 V source (minus to plus), then a resistor dropping 3.2 V, then an LED. What is the voltage across the LED?',
        kind: 'circuit',
        choices: [
          {
            t: '1.8 V',
            ok: true,
            why: `This is KVL: the 5 V rise must be matched by drops that total 5 V, and 3.2 V is already accounted for.`,
          },
          {
            t: '8.2 V',
            why: `Adding a drop to the source rise would mean the loop gains energy on each lap, and KVL forbids that.`,
          },
          {
            t: '5 V, the LED sees the full supply',
            why: `The resistor is in the same loop and takes its share. Only what's left over appears across the LED.`,
          },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ 3 */
  {
    id: 'elec-signals',
    title: 'DC, AC and signals: analog and digital',
    minutes: 35,
    summary: `A signal is a voltage that changes with time. Here's what that means for supplies, sensors and logic.`,
    skills: ['elec-signals'],
    blocks: [
      `## Why one meter reading isn't the whole story

      Picture three adapters that all have the same barrel plug. One is marked "9 V DC regulated", one is marked
      "9 V DC" with nothing else, and one is marked "9 V AC". On a meter, the first reads 9.0 V, the second reads
      12.4 V with nothing connected, and the third reads about 0 V on the DC range. Only one of them is safe to plug
      into a project that needs 9 V without further checks.

      Why do three "9 V" adapters read so differently? Because a voltage is only fully described by how it varies
      with time. A single meter reading can't tell a steady DC rail from a DC rail with ripple, or from an AC output.
      Those differences decide whether a supply is safe for a circuit, and what a signal means. We'll classify all
      three adapters in the last section of this lesson.`,

      `## DC and AC: does the polarity ever reverse?

      **DC (direct current)** means the voltage keeps one polarity. A battery gives you DC, and so does a regulator
      output. Almost every electronic part in this course runs on DC.

      **AC (alternating current)** means the voltage swings both positive and negative around zero, usually as a sine
      wave. Mains electricity is AC at 50 or 60 Hz. The reason is the transformer: it changes voltage efficiently,
      and it only works with a changing current.

      To describe an AC waveform you need three things:

      - its **frequency** (hertz, cycles per second) and its **period** (seconds per cycle, T = 1 / f)
      - its **amplitude**: the peak voltage, or the peak-to-peak voltage
      - its **RMS** value: the DC voltage that would deliver the same heating power into a resistor. For a sine wave,
        V rms = V peak / √2 ≈ 0.707 × V peak. "230 V mains" is an RMS figure, and its peak is about 325 V.

      That's all the RMS theory embedded work normally needs. The place it catches people out is the peak: a
      transformer marked 9 V AC produces peaks near 12.7 V.`,

      {
        t: 'figure',
        svg: figWaveforms,
        caption: `All four share the same axes: voltage upward, time to the right. The AC waveform is the only one that crosses zero.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'An oscilloscope shows a sine wave of 10 V peak-to-peak, centred on zero. What is its RMS value?',
            kind: 'concept',
            choices: [
              {
                t: '3.5 V',
                ok: true,
                why: `The peak is half the peak-to-peak, 5 V, and V rms = 5 V / √2 ≈ 3.5 V.`,
              },
              {
                t: '7.1 V',
                why: `This applies the √2 factor to the peak-to-peak figure. The factor relates RMS to the peak, which is half the peak-to-peak here.`,
              },
              {
                t: '5.0 V',
                why: `That's the peak. RMS is the steady DC voltage that heats a resistor equally, and for a sine wave it's lower than the peak.`,
              },
              {
                t: '14.1 V',
                why: `Multiplying by √2 goes from RMS to peak. Here you start from the peak and want RMS, so the factor goes the other way.`,
              },
            ],
          },
        ],
      },

      `## How mains AC becomes a DC rail

      Your circuits run on DC, and the wall socket supplies AC, so something has to convert one to the other. A
      classic unregulated adapter does it with three parts: a transformer, a rectifier (diodes that turn both
      half-cycles positive) and a large capacitor.

      The capacitor charges up to the peak, then supplies the load on its own until the next peak arrives. Between
      peaks its voltage sags. That sag is called **ripple**.

      How big is the ripple? It follows directly from the capacitor relation I = C × dV/dt, rearranged:

      **ΔV ≈ I × Δt / C**

      Here Δt is the time between charging peaks (10 ms for full-wave rectified 50 Hz).

      Two things follow from this:

      - The output of an unregulated supply depends on the load. Lightly loaded, it sits near the peak, which is why
        the unmarked "9 V" adapter read 12.4 V. Loaded, it sags and ripples.
      - A **regulator** placed after the capacitor removes most of the ripple and holds the output constant. That
        works as long as the lowest point of the ripple stays above the regulator's minimum input voltage.

      Modern USB chargers are switching supplies, and they do regulate properly. They add their own high-frequency
      ripple, though, of tens of millivolts. An ADC can see that.`,

      {
        t: 'callout',
        kind: 'warn',
        md: `Mains voltage can kill. Nothing in this course requires you to open a mains-powered device or to work on the primary side of a power supply. Use a ready-made, certified adapter or USB supply, and treat its low-voltage output as your starting point.`,
      },

      `## What makes a voltage a signal

      A **signal** is a voltage (or current) whose variation with time carries information. Whether you call a wire
      "power" or "signal" depends on what you intend it for. The physics is the same, and both obey the same laws.

      It helps to split any waveform into two parts: a **DC component** (its average level) and an **AC component**
      (the variation around that average). A microphone output might be 1.65 V DC with 20 mV of AC on top. The audio
      is the 20 mV.

      ### Analog signals: every voltage means something

      An **analog** signal is meaningful at every voltage within its range. A temperature sensor that outputs 10 mV
      per degree is analog: 0.250 V and 0.251 V mean different temperatures.

      That has a cost. Any noise added to an analog signal becomes part of it, and afterwards you can't tell it apart
      from the real value.

      ### Digital signals: only two ranges matter

      A **digital** signal uses only two voltage ranges: a low range that means 0 and a high range that means 1. The
      receiver doesn't care whether a high is 3.1 V or 3.3 V.

      This is what makes digital robust. Noise smaller than the gap between the ranges is ignored at every stage,
      instead of building up along the way.

      A digital signal is still an analog voltage, though. It takes real time to move between levels (the
      **rise time** and **fall time**). It overshoots and rings on long wires. And while it's passing between the two
      ranges, its meaning is undefined. Most "impossible" digital bugs are analog problems on a digital wire.

      | | Analog | Digital |
      |---|---|---|
      | Information is in | the exact voltage | which of two ranges |
      | Effect of small noise | corrupts the value | none |
      | Typical examples | thermistor divider, microphone, battery voltage | GPIO, UART, SPI, I2C |
      | MCU peripheral | ADC, DAC, comparator | GPIO, timers, serial peripherals |`,

      {
        t: 'predict',
        q: `A UART line idles high at 3.3 V and sends bytes as a stream of highs and lows. You measure it with a multimeter on the DC volts range while data is flowing continuously. What will the meter show?`,
        reveal: `You'll see something between 0 and 3.3 V, steady or wandering slowly: perhaps 2 V. A multimeter averages over a fraction of a second, so it shows the DC component of the waveform, and that depends on how much of the time the line is high. The individual bits are around 100 µs each at 9600 baud, far too short for the meter to show. So a multimeter answers "is there a supply voltage here?" and "is this line stuck?". To see a signal you need an oscilloscope or a logic analyser. On a data line, a reading that is neither a clean high nor a clean low usually means "there is activity" and not "there is a fault".`,
      },

      `## Worked example: is the ripple acceptable?

      Let's use the ripple formula on a real case. An unregulated supply uses a full-wave rectifier on 50 Hz mains
      and a 1000 µF capacitor. The load draws 100 mA. Peaks arrive every 10 ms.

      Put those into the formula, in amps, seconds and farads:

      ΔV ≈ I × Δt / C = 0.1 A × 0.010 s / 0.001 F = **1.0 V** of ripple.

      If the peak is 12 V, the rail swings between about 11 V and 12 V, a hundred times a second. Whether that's
      acceptable depends on what it feeds. For a 5 V regulator that needs at least 7 V in, it's fine. For a 9 V
      regulator that needs 11 V in, there is no margin left.`,

      {
        t: 'figure',
        caption: `The worked example drawn to scale (illustrative): 12 V peaks every 10 ms, about 1 V of ripple, and the 7 V minimum of a 5 V regulator well below the lowest point. The voltage axis starts at 6 V.`,
        svg: figRipple,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'You need to confirm that a regulated 3.3 V rail has less than 50 mV of ripple. Which reading tells you?',
            kind: 'concept',
            choices: [
              {
                t: "An oscilloscope's peak-to-peak reading",
                ok: true,
                why: `A scope shows the voltage against time, so you can see the variation itself and measure its size from top to bottom, which is what the 50 mV limit describes.`,
              },
              {
                t: 'A multimeter on DC volts, to the millivolt',
                why: `The meter averages over a fraction of a second. It shows the DC level and smooths away the very variation you want to measure.`,
              },
              {
                t: "A multimeter's resistance range, rail to ground",
                why: `A resistance reading needs the power off, and it says nothing about how the voltage varies in time.`,
              },
            ],
          },
        ],
      },

      {
        t: 'exercise',
        prompt: `A small transformer is marked 12 V AC (RMS). What is the peak voltage of its output, before any diode drops?`,
        hints: [`The RMS and peak values of a sine wave are related by a fixed factor.`, `V peak = V rms × √2.`],
        solution: `12 × 1.414 = **17.0 V**. After a bridge rectifier (two diode drops, about 1.4 V), a capacitor charges to roughly 15.6 V at light load. A part rated for 16 V is uncomfortably close to that, and mains voltage itself varies by several percent. This is why a "12 V" unregulated supply can destroy a 12 V device.`,
        answer: { type: 'number', value: 16.97, tol: 0.2, unit: 'V' },
      },

      {
        t: 'exercise',
        prompt: `The load in the worked example grows to 400 mA and you want no more than 0.5 V of ripple. What minimum capacitance is needed, in microfarads? (Full-wave, 50 Hz.)`,
        hints: [
          `Rearrange ΔV = I × Δt / C so that C is on its own.`,
          `C = I × Δt / ΔV. With I in amps, Δt = 0.010 s and ΔV in volts, the answer comes out in farads.`,
        ],
        solution: `C = 0.4 × 0.010 / 0.5 = 0.008 F = **8000 µF**. You'd fit the next standard value above that, 10 000 µF. Notice the cost: four times the current and half the allowed ripple need eight times the capacitance. At this point a switching regulator, which tolerates large input ripple, is the better design.`,
        answer: { type: 'number', value: 8000, tol: 100, unit: 'µF' },
      },

      {
        t: 'worked',
        title: 'Does the regulator stay in regulation on a low-mains day?',
        problem: `A 5 V regulator needs at least **7 V** at its input. Its unregulated supply is full-wave rectified **50 Hz** (peaks every 10 ms), peaks at **9 V** at normal mains, and feeds a **250 mA** load from a **2200 µF** capacitor. Mains voltage varies, so assume the peak can fall by **10 %**. Does the regulator stay in regulation, and if not, what capacitor fixes it?`,
        steps: [
          {
            ask: 'How much ripple does the 2200 µF capacitor give?',
            md: `ΔV ≈ I × Δt / C = 0.25 A × 0.010 s / 0.0022 F = **1.14 V**.`,
          },
          {
            ask: 'What is the lowest input voltage at normal mains?',
            md: `9 V − 1.14 V = **7.86 V**. That's above 7 V, with 0.86 V to spare.`,
          },
          {
            ask: 'And with the peak 10 % low?',
            md: `The peak becomes 8.1 V and the lowest point 8.1 − 1.14 = **6.96 V**. That's below 7 V, so the regulator drops out of regulation at every trough, a hundred times a second.`,
          },
          {
            ask: 'What capacitance keeps the lowest point at 7 V or above in that case?',
            md: `The allowed ripple is 8.1 − 7 = 1.1 V. C = I × Δt / ΔV = 0.25 × 0.010 / 1.1 = 0.00227 F = **2273 µF**. Round up to the next standard value, 3300 µF: the ripple becomes 0.76 V and the lowest point 7.34 V.`,
          },
        ],
        takeaway: `Check the lowest point of the ripple, at the lowest input you expect, against the regulator's minimum input. The peak tells you nothing about dropout. Then round the capacitor up, never down.`,
      },

      {
        t: 'callout',
        kind: 'mistake',
        md: `**Choosing an adapter by plug size and the big number on the label.** Check four things: whether the output is AC or DC, whether it's regulated or not, the voltage, and the polarity of the barrel (the small diagram that shows whether the centre pin is positive). Then confirm with a meter before you connect anything you care about.`,
      },

      {
        t: 'worked',
        title: 'Checking an adapter before it meets your board',
        problem: `A board needs **5 V DC, centre-positive**, at up to about **50 mA**. You have an adapter labelled "5 V DC" with no polarity diagram. With the red probe on the centre pin and the black probe on the outer sleeve, the meter's DC range reads **−5.1 V** with nothing connected. Decide whether it can be used, and how you'd test a suitable adapter under load.`,
        steps: [
          {
            ask: 'What does the minus sign tell you?',
            md: `The meter reports the red probe relative to the black one. A negative reading means the centre pin is negative relative to the sleeve: this adapter is **centre-negative**.`,
          },
          {
            ask: 'What happens if you plug it in anyway?',
            md: `The board would get −5.1 V across its supply input: reverse polarity. Unless the board has reverse-polarity protection (the lesson on diodes shows a circuit that provides it), that can destroy it. Don't connect it.`,
          },
          {
            ask: "A centre-positive adapter reads 5.1 V unloaded. What test load draws about the board's current, and how big must it be?",
            md: `100 Ω draws 5.1 V / 100 Ω = **51 mA** and dissipates 5.1² / 100 = **0.26 W**. That's over half of a 0.5 W rating, so use a **1 W** resistor.`,
          },
          {
            ask: 'What reading under the load tells you the adapter is regulated?',
            md: `If the voltage stays close to 5.1 V with the 51 mA load connected, the adapter behaves like a regulated supply. An unregulated one reads high when unloaded and falls noticeably under load, like the "9 V DC" adapter in this lesson.`,
          },
        ],
        takeaway: `Polarity, then the unloaded voltage, then the voltage under a known load, all before the board is connected. Each step needs only a meter and a resistor, and each one catches a fault that could otherwise reach the board.`,
      },

      {
        t: 'callout',
        kind: 'safe',
        md: `**First power-up on a new supply.** Connect the board only after the polarity and voltage check out. If you're using a bench supply with a current limit, set the voltage before you connect anything, and set the limit a little above the board's expected draw. Then a wiring fault can draw no more than that limit, which gives you time to switch off before a part overheats. Watch the current reading as you switch on, and switch off at once if it sits at the limit.`,
      },

      `## Harder application: classifying three adapters

      Now you have what you need to classify the three adapters from the start of this lesson, using their markings
      and meter readings.

      - "9 V DC regulated", 9.0 V unloaded: this is a regulated supply. It's safe for a 9 V input.
      - "9 V DC", 12.4 V unloaded: this is an unregulated supply. It will fall towards 9 V only at its rated load. A
        light load such as a microcontroller board will see 12 V or more. It's safe only if the board's regulator
        accepts that voltage and can shed the heat.
      - "9 V AC", about 0 V on the DC range: this is an AC output. Its average is zero, and the average is what the
        DC range shows. On the AC range it would read about 9 V. Connected to a DC-only board with no rectifier, it
        applies reverse voltage fifty times a second.`,

      {
        t: 'refs',
        items: [
          {
            title: 'Texas Instruments: Linear and Switching Voltage Regulator Fundamentals (SNVA558)',
            url: 'https://www.ti.com/lit/an/snva558/snva558.pdf',
            note: 'how unregulated input and ripple relate to regulator requirements',
          },
        ],
      },
      `### See it: what a digital input makes of an analog voltage

Every "digital" signal is an analog voltage that someone agreed to read as 0 or 1. The tool below lets you connect
the vocabulary of this lesson to a picture. Start with the sine wave. Read off the peak-to-peak, mean and RMS values,
and check the RMS against amplitude / √2. Then look at the lower trace, which shows what an input pin would report.

Before you touch the noise control, make a prediction. If a clean square wave gets slow edges and a little noise,
will the input see fewer transitions, the same number, or more?`,
      {
        t: 'widget',
        name: 'signal-lab',
        props: { shape: 'sine' },
        caption: `Blue is the voltage and the dashed line is its mean. The shaded band lies between VIL and VIH, where a logic input promises nothing. Green is what the input reads.`,
      },
      {
        t: 'callout',
        kind: 'why',
        md: `An input doesn't sample "the signal". It compares a voltage with a threshold. A fast edge crosses the threshold once. A slow edge spends a long time near it, and during that time any noise larger than the distance to the threshold carries the voltage across again and again. As far as firmware is concerned, each crossing is a transition. This is the electrical root of switch bounce and of false counts from slow sensors, and it's the reason for the rule that edges on a digital line should be fast.`,
      },
      `### Fix it with hysteresis

The problem is a single threshold that noise can cross in both directions. A **Schmitt trigger** input has two
thresholds instead. It goes high only above the upper one and low only below the lower one, and between them it keeps
its last state. Noise smaller than the gap can't switch it back.

Many microcontroller pins have Schmitt-trigger inputs. To find out whether yours does, and how wide the gap is, look
in the datasheet's DC characteristics table for "hysteresis" or VT+ / VT−.`,
      {
        t: 'widget',
        name: 'signal-lab',
        props: { challenge: 'clean-edges' },
        caption: `The signal here is bad on purpose. Leave the signal alone and change how the input reads it.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A Schmitt-trigger input has thresholds VT+ = 2.0 V and VT− = 1.2 V (example values). A slow edge rises through that region carrying 0.2 V peak-to-peak of noise. How many transitions does the input report on the way up?',
            kind: 'circuit',
            choices: [
              {
                t: 'One',
                ok: true,
                why: `Once the voltage passes 2.0 V the input reads high, and to read low again it would have to fall below 1.2 V. Noise of 0.2 V can't span that 0.8 V gap.`,
              },
              {
                t: 'Several, while the noise rides across 2.0 V',
                why: `That's what a single threshold does. Here, dipping back below 2.0 V changes nothing, because the input only returns low below 1.2 V.`,
              },
              {
                t: 'None until the noise is filtered out',
                why: `Noise doesn't stop the input switching. The rising signal still passes the upper threshold.`,
              },
              {
                t: 'Two: one at 1.2 V and one at 2.0 V',
                why: `On a rising edge the lower threshold does nothing. It only matters when the voltage is falling.`,
              },
            ],
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A supply is described as 5 V with 100 mV peak-to-peak ripple. Which statement is accurate?',
        kind: 'concept',
        choices: [
          {
            t: 'It is a DC supply whose voltage varies by 100 mV around its average',
            ok: true,
            why: `Ripple is the AC component riding on a DC level. The polarity never reverses.`,
          },
          {
            t: 'It is an AC supply because its voltage changes',
            why: `AC means the polarity alternates around zero. A voltage that varies but stays positive is still DC.`,
          },
          {
            t: 'The voltage is 5 V half of the time and 0.1 V the rest',
            why: `Peak-to-peak describes the size of the variation. It isn't a second level that the output switches to.`,
          },
        ],
      },
      {
        q: 'Why can a digital link tolerate noise that would ruin an analog one?',
        kind: 'concept',
        choices: [
          {
            t: 'The receiver only decides which of two ranges the voltage is in',
            ok: true,
            why: `Each receiver restores a clean level, so noise below the margin doesn't build up along a chain.`,
          },
          {
            t: 'Digital signals are immune to interference because they use higher voltages',
            why: `Digital and analog signals often share the same voltage range. The immunity comes from how the receiver interprets the voltage.`,
          },
          {
            t: 'Digital wires carry no current, so noise cannot couple in',
            why: `Digital lines carry current every time they change level, and noise couples into them the same way it does into any wire.`,
          },
        ],
      },
      {
        q: 'A 50 Hz full-wave supply has 2 V of ripple with a 470 µF capacitor. You change to 2200 µF with the same load. The ripple becomes about:',
        kind: 'circuit',
        choices: [
          { t: '0.43 V', ok: true, why: `Ripple is inversely proportional to capacitance: 2 V × 470 / 2200.` },
          { t: '9.4 V', why: `This scales the wrong way. A larger reservoir sags less between charging peaks.` },
          {
            t: '2 V, since ripple depends only on the load current',
            why: `Load current is one factor. The capacitor size sets how far that current pulls the voltage down between peaks.`,
          },
        ],
      },
      {
        q: 'A multimeter on DC volts shows 1.6 V on an SPI clock pin during a transfer. The most reasonable interpretation is:',
        kind: 'circuit',
        choices: [
          {
            t: 'The pin is toggling and the meter shows its average',
            ok: true,
            why: `A clock is high about half the time, and a meter averages far more slowly than the clock toggles.`,
          },
          {
            t: 'The pin driver is faulty and stuck at an invalid mid-level',
            why: `A stuck level would still be there when the bus is idle. A mid-range average during activity is what you'd expect.`,
          },
          {
            t: 'The supply rail has dropped to 1.6 V during the transfer',
            why: `You can measure the rail directly on a power pin. A reading on a signal pin tells you nothing certain about it.`,
          },
        ],
      },
      {
        q: 'An unmarked adapter labelled "12 V DC 500 mA" reads 16.5 V with no load and about 12 V while it powers a 450 mA load. What is it?',
        kind: 'concept',
        choices: [
          {
            t: 'An unregulated supply that only falls to 12 V near full load',
            ok: true,
            why: `With little load, the reservoir capacitor stays near the transformer peak, well above the nominal figure.`,
          },
          {
            t: 'A regulated 16.5 V supply that the manufacturer labelled incorrectly',
            why: `A regulated supply holds one voltage at any load, whatever its label says. This one changes by several volts between no load and full load.`,
          },
          {
            t: 'An AC adapter that has been mislabelled as a DC one',
            why: `On the DC range of the meter, an AC output would average to about zero. It wouldn't show a steady positive voltage.`,
          },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ 4 */
  {
    id: 'elec-rc',
    title: 'Resistors and capacitors',
    minutes: 50,
    summary: `How to choose a real resistor, what a capacitor stores, and the RC time constant behind delays, filters and debouncing.`,
    skills: ['elec-resistor-select', 'elec-rc-timing'],
    blocks: [
      `## What resistors and capacitors are for

      Resistors set currents and voltages. Capacitors store charge. That lets them smooth a supply, pass fast
      signals while blocking DC and, together with a resistor, set a time.

      So far we've treated these parts as ideal values in a formula. This lesson is about how the real parts behave,
      and we'll use three situations that depend on it. In the first, a calculation gives 263 Ω when the values you
      can buy are 220, 270 and 330. In the second, a button on an interrupt pin fires the handler five times per
      press. In the third, a board resets at random until a small ceramic part is added next to the chip.`,

      `## Resistors as real components

      **Preferred values.** You can't buy a resistor of any value you like. Resistors are made in series of values
      spaced by a constant ratio, chosen so that each value plus or minus its tolerance just meets the next one.
      **E12** has twelve values per decade for 10 % parts: 10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82. **E24**
      adds the values in between for 5 % parts, and **E96** serves 1 % parts.

      So you design to a calculated value, then pick the nearest preferred value in the *safe* direction. For a
      current-limiting resistor, for example, the safe direction is larger.

      **Tolerance.** A 10 kΩ 5 % resistor is somewhere between 9.5 kΩ and 10.5 kΩ. For a pull-up that makes no
      difference. For a divider feeding an ADC it does: two 5 % parts can put the ratio off by nearly 5 %. Use 1 %
      parts wherever a ratio sets a measurement.

      **Power rating.** The part has to dissipate P = I² × R without overheating. Aim to stay below half the rating.

      **Reading the value.** Through-hole resistors use colour bands. A four-band part has two digits, a multiplier
      and a tolerance. A five-band part has three digits, a multiplier and a tolerance. The digits are black 0,
      brown 1, red 2, orange 3, yellow 4, green 5, blue 6, violet 7, grey 8, white 9. Gold as the last band means
      5 %, and brown means 1 %.

      Surface-mount parts print the digits directly: "103" means 10 followed by 3 zeros, which is 10 kΩ. When in
      doubt, measure the part with a multimeter before you fit it. Brown, red and orange look alike under poor
      light.`,

      {
        t: 'widget',
        name: 'resistor-code',
        props: { mode: 'quiz' },
        caption: `Read the bands and give the value. Get five in a row before you move on.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A divider for an ADC uses two 10 kΩ, 5 % resistors across 3.3 V. Over every combination the tolerances allow, what range can the output fall in?',
            kind: 'circuit',
            choices: [
              {
                t: '1.57 V to 1.73 V',
                ok: true,
                why: `The extremes come with one part at 9.5 kΩ and the other at 10.5 kΩ: 3.3 × 9.5 / 20 = 1.57 V and 3.3 × 10.5 / 20 = 1.73 V, nearly 5 % either side of 1.65 V.`,
              },
              {
                t: '1.65 V exactly',
                why: `That's the nominal value. Each part can sit anywhere within its tolerance, so the ratio, and with it the output, can move.`,
              },
              {
                t: '1.61 V to 1.69 V',
                why: `This assumes the errors partly cancel. In the worst case one part is high and the other low, and the ratio moves by nearly the full 5 %.`,
              },
              {
                t: '1.40 V to 1.90 V',
                why: `That's about 15 % either side, more than two 5 % parts can produce. Try the sum with 9.5 kΩ on top and 10.5 kΩ below, then the other way round.`,
              },
            ],
          },
        ],
      },

      `## Capacitors: parts that store charge

      A capacitor is two conductors separated by an insulator. When you push charge onto one plate and off the other,
      a voltage builds up between them. **Capacitance** (measured in farads) is how much charge the part holds per
      volt: Q = C × V.

      The relation that explains how it behaves in a circuit is

      **I = C × dV/dt**

      In words: the current is the capacitance times how fast the voltage is changing. You can read that two ways.

      - To change the voltage across a capacitor you have to move charge, and that takes current and time. So **the
        voltage across a capacitor cannot jump.** A capacitor opposes sudden changes in voltage.
      - A capacitor passes current only while its voltage is changing. With steady DC across it, the current is
        zero, and it looks like an open circuit. For fast changes it looks like a low impedance.

      Those two facts cover nearly every use. A capacitor smooths a supply (it resists voltage change), it passes
      fast signals while blocking DC, and with a resistor it sets a time.`,

      {
        t: 'check',
        questions: [
          {
            q: 'A constant 1 mA flows into a 1 µF capacitor. How fast does its voltage rise?',
            kind: 'circuit',
            choices: [
              {
                t: '1 V every millisecond',
                ok: true,
                why: `From I = C × dV/dt, dV/dt = I / C = 1 mA / 1 µF = 1000 V/s, which is 1 V per millisecond.`,
              },
              {
                t: '1 mV every millisecond',
                why: `This is a factor of a thousand too slow. Milli divided by micro leaves a factor of a thousand, which puts the rate in the thousands of volts per second.`,
              },
              {
                t: '1 V every second',
                why: `The prefixes don't cancel: milli over micro is a thousand, so the rate is a thousand volts per second.`,
              },
              {
                t: "It stays at 0 V; DC can't flow in",
                why: `A capacitor looks like an open circuit only once its voltage has stopped changing. A current flowing in is exactly what makes the voltage change.`,
              },
            ],
          },
        ],
      },

      `## The RC time constant: how long charging takes

      Let's see how a capacitor and a resistor set a time. Charge a capacitor through a resistor from a step of
      voltage V, and follow what happens.

      At the start the capacitor has 0 V across it, so the full voltage is across R and the current is V / R. As the
      capacitor charges, less voltage is left across R. The current falls, and the charging slows down. The further
      it gets, the slower it goes, and the result is an exponential curve:

      **Vc(t) = V × (1 − e^(−t / τ))**, with **τ = R × C**

      τ (tau) is the **time constant**. It comes out in seconds when R is in ohms and C is in farads. A handier
      version: kilohms times microfarads gives milliseconds.

      | Time | Charged to |
      |---|---|
      | 1 τ | 63 % |
      | 2 τ | 86 % |
      | 3 τ | 95 % |
      | 5 τ | 99 % ("fully charged" for practical purposes) |

      Discharging follows the mirror image: Vc(t) = V × e^(−t / τ), which reaches 37 % after one τ.

      Often you want to know when the voltage crosses some threshold Vth while charging. Solving the charging
      equation for time gives **t = −τ × ln(1 − Vth / V)**. For a threshold at half the supply, that works out to
      t = 0.69 τ.`,

      {
        t: 'figure',
        caption: `The charging curve with the points from the table marked: half the supply at 0.69 τ, then 63, 86, 95 and 99 % at 1, 2, 3 and 5 time constants.`,
        svg: figRcCurve,
      },

      {
        t: 'predict',
        q: `A 10 kΩ resistor charges a 100 nF capacitor from 3.3 V. Roughly how long until the capacitor is "fully" charged?`,
        choices: [
          {
            t: 'About 1 ms',
            why: `That's one time constant. After one τ the capacitor has reached only 63 % of the final value.`,
          },
          {
            t: 'About 5 ms',
            ok: true,
            why: `Yes. τ = 10 kΩ × 100 nF = 1 ms, and after five time constants the voltage is within 1 % of the supply.`,
          },
          {
            t: 'Instantly; 100 nF is tiny',
            why: `Small is relative. The resistor limits the charging current to 0.33 mA at most, and the charge still has to be delivered.`,
          },
        ],
        reveal: `τ = R × C = 10 000 × 0.000 000 1 = 0.001 s. The capacitor reaches 63 % (2.08 V) at 1 ms and 99 % at 5 ms. Try it below. Then change R or C by a factor of ten, and predict the new curve before you look.`,
      },

      {
        t: 'widget',
        name: 'rc-circuit',
        props: { r: 10000, c: 1e-7, mode: 'charge' },
        caption: `This is the step response of an RC circuit. Find the time at which the voltage crosses half the supply, and compare it with 0.69 τ.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'An uncharged capacitor is connected through 1 kΩ to a 3.3 V supply. What current flows at the first instant?',
            kind: 'circuit',
            choices: [
              {
                t: '3.3 mA',
                ok: true,
                why: `The capacitor's voltage can't jump, so at that instant it still has 0 V across it and all 3.3 V is across the resistor: 3.3 V / 1 kΩ.`,
              },
              {
                t: 'Zero, it blocks DC',
                why: `A capacitor passes no current once it's charged. At the first instant it's empty, and current flows to charge it.`,
              },
              {
                t: '1.65 mA',
                why: `Half the supply across the resistor happens partway through charging, at about 0.69 τ. At the start the resistor has the whole supply.`,
              },
              {
                t: '3.3 A',
                why: `Check the units: volts divided by kilohms gives milliamps.`,
              },
            ],
          },
        ],
      },

      `## Capacitors on real hardware

      **Capacitor types you will meet**

      | Type | Typical range | Polarised? | Used for |
      |---|---|---|---|
      | Ceramic (MLCC) | 1 pF to about 100 µF | No | Decoupling, filtering, timing. Fast, low internal resistance |
      | Aluminium electrolytic | 1 µF to many mF | **Yes** | Bulk energy storage, low-frequency smoothing |
      | Tantalum / polymer | 1 µF to several hundred µF | **Yes** | Compact bulk capacitance |

      **Polarity.** "Polarised" in the table means the part has to go in one way round. An electrolytic capacitor has
      a positive and a negative lead, and the negative side is marked with a stripe and has the shorter lead. Fitted
      backwards, its insulating oxide layer breaks down. The part then conducts, heats up, and can vent or burst.
      Tantalum parts fail more violently. Check polarity before applying power, every time.

      **Voltage rating.** Every capacitor has a maximum working voltage. Use a part rated comfortably above the
      highest voltage it will see, with at least 25 % margin. Allow more for ceramics, because their real capacitance
      falls as the DC voltage across them approaches the rating (see the manufacturer's DC-bias curves).

      **Markings.** Small ceramics use a three-digit code in picofarads. "104" is 10 followed by 4 zeros, in pF:
      100 000 pF = 100 nF. "220" is 22 pF. Electrolytics print the value and the voltage in full.

      **Decoupling versus bulk.** These are two different jobs.

      - A **decoupling** (bypass) capacitor is a small ceramic, typically 100 nF, placed right at an IC's power pin.
        When the chip's logic switches, it demands a burst of current within nanoseconds. The supply wiring has
        inductance and can't deliver current that quickly, so the local capacitor supplies it instead. This is the
        small ceramic part from the third situation at the start. Position matters more than value.
      - A **bulk** capacitor is a larger one (10 µF to hundreds of µF) that holds the rail up during slower, larger
        demands, such as a radio starting to transmit or a motor starting.

      We'll come back to both in the power lesson, where you will size them.`,

      {
        t: 'worked',
        title: "Choosing a capacitor's voltage rating",
        problem: `A board is powered from an unregulated adapter labelled "12 V DC". With no load it measures **16.5 V**. You need an aluminium electrolytic bulk capacitor across its input, and the ratings on offer are **16 V**, **25 V** and **35 V**. Choose one using the 25 % margin from this lesson, and say what you check as you fit it.`,
        steps: [
          {
            ask: 'What is the highest voltage the capacitor will see?',
            md: `The measured **16.5 V**, which is higher than the 12 V on the label. An unregulated adapter sits near its peak at light load, and the board will be lightly loaded at times.`,
          },
          {
            ask: 'What rating does a 25 % margin require?',
            md: `16.5 V × 1.25 = **20.6 V**.`,
          },
          {
            ask: 'Which part do you fit?',
            md: `16 V is below even the unloaded voltage. 25 V clears 20.6 V, so fit the **25 V** part. A ceramic would need more margin still, because its capacitance falls as the DC voltage approaches its rating.`,
          },
          {
            ask: 'What do you check as you fit it?',
            md: `Polarity. On an aluminium electrolytic the stripe marks the negative lead, so the stripe goes to ground. Check it against the board's marking before you apply power.`,
          },
        ],
        takeaway: `Rate a capacitor for the highest voltage it can actually see, measured, plus margin. The nominal figure on a supply's label is often not the highest voltage it produces.`,
      },

      {
        t: 'callout',
        kind: 'safe',
        md: `**Charged capacitors and first power-up.** A capacitor keeps its charge after the supply is removed, and a large one can deliver a big current if its leads are shorted. Before you handle or rework a board with large capacitors, discharge them through a resistor and confirm with a meter that the voltage is near zero. The time constant tells you how long to wait: 1000 µF through 1 kΩ gives τ = 1 s, so allow at least 5 s. For the first power-up after fitting an electrolytic, check its polarity once more, and use a current-limited supply if you have one, so that a reversed part draws a limited current instead of heating until it vents.`,
      },

      `## Worked example: debouncing a button

      Now for the button that fired its handler five times. A mechanical switch doesn't close once. Its contacts
      bounce for a few milliseconds, and that produces several rapid edges. A microcontroller is fast enough to see
      every one of them.

      Here's the fix. Put a resistor in series from the switch node to the pin, and a capacitor from the pin to
      ground. The capacitor's voltage can't jump, so brief bounces only nudge it. The pin sees one slow edge.

      That leaves the values to choose. You want τ longer than the bounce time but shorter than a person would
      notice. Say the bounce lasts up to 5 ms. Then R = 10 kΩ and C = 1 µF give τ = 10 ms, and the pin crosses a
      mid-supply threshold about 7 ms after the contacts settle.`,

      {
        t: 'widget',
        name: 'rc-circuit',
        props: { r: 10000, c: 1e-6, mode: 'debounce' },
        caption: `A bouncing switch feeding an RC filter. Reduce C until the bounces come through, then find the smallest value that gives one clean edge.`,
      },

      {
        t: 'callout',
        kind: 'mistake',
        md: `**Feeding a slow RC edge into an ordinary digital input and expecting one clean transition.** A slowly rising voltage lingers in the undefined region between the low and high thresholds, and there noise can make an ordinary input toggle several times. Inputs with **Schmitt trigger** hysteresis (different thresholds for rising and falling) handle slow edges correctly. Check whether your MCU's GPIO inputs have hysteresis, or finish the job with a software debounce.`,
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Design choice: hardware or software debounce?',
        md: `An RC filter costs two parts per button. In return it fixes the signal for everything downstream, including interrupts and wake-from-sleep logic. Software debouncing means ignoring further edges for 20 ms, or sampling every few milliseconds and requiring the samples to agree. It costs no parts and it's quick to tune, but the pin still sees the bounces, so an edge interrupt fires several times. Common practice is to use software for ordinary buttons, and to add the RC when the button has to wake the processor or drive hardware directly.`,
      },

      {
        t: 'worked',
        title: 'Sizing a debounce capacitor for a 22 kΩ resistor',
        problem: `A button's contacts bounce for up to **8 ms**. You'll use the series-R, C-to-ground circuit from this lesson with a **22 kΩ** resistor. The capacitors to hand are E12 values: 330 nF, 390 nF and 470 nF. Choose C so that τ is longer than the bounce, then find when the pin crosses a mid-supply threshold after the contacts settle.`,
        steps: [
          {
            ask: 'What capacitance gives τ = 8 ms with 22 kΩ?',
            md: `C = τ / R = 8 ms / 22 kΩ = 0.36 µF, or **364 nF**.`,
          },
          {
            ask: 'Which value do you fit?',
            md: `τ has to be longer than the bounce, so round up. 390 nF gives 22 kΩ × 390 nF = 8.6 ms, barely longer. 470 nF gives **10.3 ms**, which leaves some margin, so fit 470 nF.`,
          },
          {
            ask: 'How long after the contacts settle does the pin cross half the supply?',
            md: `t = 0.69 τ = 0.69 × 10.3 ms = **7.1 ms**.`,
          },
          {
            ask: 'Is that delay acceptable, and is anything else needed?',
            md: `About 7 ms is the same delay the lesson's own design gave, too short for a person to notice. The edge is still slow, so the pin should have Schmitt-trigger hysteresis, or the firmware should confirm the level, as the mistake callout above explains.`,
          },
        ],
        takeaway: `Pick τ from the bounce time, round the capacitor up, then check the threshold crossing time with t = −τ × ln(1 − Vth / V). The same three steps size any RC delay.`,
      },

      {
        t: 'exercise',
        prompt: `A reset circuit holds an enable pin low at power-up using a 10 kΩ resistor to 3.3 V and a 1 µF capacitor to ground. The chip treats the pin as high once it passes 75 % of the supply. How long after power is applied does that happen, in milliseconds?`,
        hints: [
          `Start by finding τ = R × C.`,
          `Use t = −τ × ln(1 − fraction). The fraction here is 0.75.`,
          `ln(0.25) = −1.386.`,
        ],
        solution: `τ = 10 kΩ × 1 µF = 10 ms. Then t = −10 ms × ln(1 − 0.75) = 10 ms × 1.386 = **13.9 ms**. That delay gives the supply time to settle before the chip starts. The 75 % figure is an assumption for this exercise, so take the real threshold from the chip's datasheet.`,
        answer: { type: 'number', value: 13.86, tol: 0.3, unit: 'ms' },
      },

      `## Harder application: a filter is the same circuit

      Look again at the debounce circuit: a series R, then a C to ground. That arrangement has a second name, the
      **low-pass filter**. Slow changes pass through it, and fast ones are attenuated. Its **cutoff frequency** is
      where the output has fallen to about 71 % of the input amplitude, and it's given by

      **fc = 1 / (2π × R × C)**`,

      {
        t: 'exercise',
        prompt: `A sensor signal changes at most a few times per second, but it carries 50 Hz hum. You add a low-pass filter with R = 16 kΩ and C = 1 µF before the ADC. What is its cutoff frequency in hertz?`,
        hints: [`Use fc = 1 / (2π × R × C), with R in ohms and C in farads.`, `R × C = 0.016 s.`],
        solution: `fc = 1 / (2π × 0.016) = **9.9 Hz**. A signal of a few hertz passes almost unchanged. The 50 Hz hum is five times above the cutoff, and it's reduced to roughly a fifth. What you pay for that is delay: τ = 16 ms, so the output takes about 80 ms (5 τ) to settle after a step. Every filter trades noise rejection against response time.`,
        answer: { type: 'number', value: 9.95, tol: 0.3, unit: 'Hz' },
      },

      {
        t: 'refs',
        items: [
          {
            title: 'IEC 60063: Preferred number series for resistors and capacitors',
            url: 'https://webstore.iec.ch/en/publication/22025',
            note: 'the standard that defines E6 to E192',
          },
          {
            title: 'Murata: capacitor basics and DC-bias characteristics',
            url: 'https://www.murata.com/en-global/support/faqs/capacitor/ceramiccapacitor/char/0005',
            note: 'why a ceramic capacitor loses capacitance under DC voltage',
          },
          {
            title: 'Texas Instruments: Debounce a Switch (SCEA094)',
            url: 'https://www.ti.com/lit/ab/scea094/scea094.pdf',
            note: 'RC plus Schmitt-trigger debounce',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A calculation for an LED series resistor gives 136 Ω as the minimum. From the E12 series you should fit:',
        kind: 'circuit',
        choices: [
          {
            t: '150 Ω',
            ok: true,
            why: `For a current limit you round up. The next preferred value above the minimum keeps the current below the target.`,
          },
          {
            t: '120 Ω',
            why: `This is the next preferred value down. A value below the minimum lets more current flow than the design allows.`,
          },
          {
            t: '136 Ω exactly, ordered specially',
            why: `With a 5 % tolerance, a nominal 136 Ω part could be lower than the minimum anyway. Preferred values exist to avoid this.`,
          },
        ],
      },
      {
        q: 'A ceramic capacitor is marked 473. Its value is:',
        kind: 'concept',
        choices: [
          { t: '47 nF', ok: true, why: `47 followed by three zeros is 47 000 pF, which is 47 nF.` },
          {
            t: '473 pF',
            why: `The third digit is a multiplier (the number of zeros). It isn't a third significant digit.`,
          },
          { t: '4.73 µF', why: `The code counts in picofarads. 47 000 pF is far smaller than a microfarad.` },
        ],
      },
      {
        q: 'An RC circuit has R = 47 kΩ and C = 10 µF. Its time constant is:',
        kind: 'circuit',
        choices: [
          { t: '470 ms', ok: true, why: `Kilohms times microfarads gives milliseconds: 47 × 10.` },
          { t: '4.7 ms', why: `This is out by a factor of a hundred. Check the unit prefixes: k times µ leaves m.` },
          {
            t: '4.7 s',
            why: `This treats the capacitor as 100 µF. Kilohms times microfarads gives milliseconds directly.`,
          },
        ],
      },
      {
        q: 'What does a capacitor do to the voltage across it when the circuit tries to change that voltage abruptly?',
        kind: 'concept',
        choices: [
          {
            t: 'It holds the voltage momentarily and lets it change only as charge flows in or out',
            ok: true,
            why: `To change the voltage, charge has to move, and that takes current over time: I = C × dV/dt.`,
          },
          {
            t: 'It blocks the change permanently, holding its original voltage',
            why: `A capacitor delays a change. Given current and time, its voltage moves to any new value.`,
          },
          {
            t: 'It lets the voltage jump at once but limits the current that flows',
            why: `Limiting how fast the current changes is what an inductor does. A capacitor will supply or absorb a large current to resist a jump in voltage.`,
          },
        ],
      },
      {
        q: 'An electrolytic capacitor is fitted with its stripe towards the positive rail. What is the likely outcome?',
        kind: 'circuit',
        choices: [
          {
            t: 'It conducts, heats up and may vent or burst',
            ok: true,
            why: `The stripe marks the negative lead. Reverse voltage destroys the oxide insulation, and the part becomes a heater.`,
          },
          {
            t: 'It works normally with slightly less capacitance',
            why: `Only non-polarised types such as ceramics don't care about direction. An electrolytic depends on correct polarity for its insulation.`,
          },
          {
            t: 'Nothing; the stripe marks the positive lead',
            why: `On aluminium electrolytics the stripe marks the negative lead. Some tantalum parts mark the positive one, which is why the datasheet matters.`,
          },
        ],
      },
      {
        q: "Why is a 100 nF capacitor placed within millimetres of a chip's power pin instead of anywhere convenient on the rail?",
        kind: 'concept',
        choices: [
          {
            t: 'Wiring between capacitor and pin adds inductance, which slows current delivery',
            ok: true,
            why: `The capacitor is there to supply nanosecond current bursts. Any extra track length in that path adds inductance exactly where speed is needed.`,
          },
          {
            t: 'Capacitors gradually lose their stored charge along the resistance of long tracks',
            why: `Track resistance doesn't drain a capacitor. The issue is how quickly current can be delivered, and how much charge is held doesn't come into it.`,
          },
          {
            t: 'A capacitor close to the pin reduces the total capacitance the board requires',
            why: `Placement doesn't change how much capacitance there is. It changes how useful that capacitance is for fast demands.`,
          },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ 5 */
  {
    id: 'elec-diodes',
    title: 'Inductors and diodes',
    minutes: 50,
    summary: `Why a coil fights being switched off, how a diode steers current, and how to size the resistor for an LED.`,
    skills: ['elec-led-resistor', 'elec-flyback'],
    blocks: [
      `## Why coils and diodes belong in one lesson

      Here's a fault that puzzles people. A relay driven from a transistor works on the bench for a week. Then it
      starts resetting the microcontroller whenever the relay releases, and eventually it kills the transistor. No
      supply voltage in the design is above 5 V. So where does the damage come from?

      It comes from the relay's coil. A coil is an **inductor**: it stores energy in a magnetic field and opposes any
      sudden change in its current. When you switch a coil off, it generates a voltage far above the supply. The
      cure is a **diode**, a part that conducts in one direction, placed so that it gives the coil's current a safe
      path. The two parts meet whenever a coil is switched off, which is why we cover them together.

      This lesson also covers LEDs, which are diodes, and how to size their series resistor.`,

      `## Inductors: inertia for current

      An inductor is a coil of wire. Current through it builds a magnetic field, and that field stores energy. The
      relation that governs it mirrors the capacitor's, with voltage and current swapped:

      **V = L × dI/dt**

      In words: the voltage across the inductor is its inductance L times how fast the current is changing. As with
      the capacitor, you can read it two ways.

      - To change the current through an inductor you have to apply a voltage for a time. So **the current through an
        inductor cannot jump.** An inductor opposes sudden changes in current.
      - With steady DC, dI/dt is zero, so there's no voltage across an ideal inductor. It looks like a wire.

      Side by side, the two parts are mirror images:

      | | Capacitor | Inductor |
      |---|---|---|
      | Stores energy in | electric field | magnetic field |
      | Cannot change instantly | voltage across it | current through it |
      | Steady DC | open circuit | short circuit |
      | Relation | I = C × dV/dt | V = L × dI/dt |

      You don't need to fit a part labelled "inductor" to have one. Every relay coil, motor winding, solenoid and
      loudspeaker is an inductor, and every length of wire has a little inductance.

      ## Inductive kick: what happens when you switch a coil off

      Now back to the relay. Current is flowing through its coil. The transistor switches off and tries to bring
      that current to zero in less than a microsecond.

      The inductor doesn't permit that. Look at the relation again: V = L × dI/dt. The transistor is demanding a
      dI/dt that is huge and negative, so the voltage across the coil becomes whatever is needed to keep the current
      flowing.

      The end of the coil connected to the transistor shoots up to tens or hundreds of volts, until something breaks
      down and provides a path. Usually that something is the transistor. This is **inductive kick**, also called
      flyback.`,

      {
        t: 'exercise',
        prompt: `A relay coil of 100 mH carries 50 mA. A switch tries to stop that current in 1 µs. Using V = L × dI/dt, what voltage would the coil generate?`,
        hints: [
          `dI/dt is the change in current divided by the time it takes: 0.05 A in 0.000 001 s.`,
          `Multiply that by L = 0.1 H.`,
        ],
        solution: `dI/dt = 0.05 / 0.000 001 = 50 000 A/s. V = 0.1 × 50 000 = **5000 V**. In practice the voltage never gets that far. It rises until it reaches the transistor's breakdown voltage (a few tens of volts for a small transistor). Then the transistor conducts in avalanche and absorbs the coil's energy as heat. Each release damages it a little.`,
        answer: { type: 'number', value: 5000, tol: 50, unit: 'V' },
      },

      `## Diodes: one-way parts for current

      A diode conducts in one direction. Its two terminals are the **anode** and the **cathode**, and conventional
      current flows from anode to cathode. On a schematic, the triangle in the symbol points the way current can
      flow, and the bar is the cathode. On the part itself, a band marks the cathode.

      It's tempting to picture a diode as a switch with zero resistance. It isn't one. While it conducts, it keeps a
      nearly constant **forward voltage** (Vf) across itself, almost regardless of the current:

      | Diode | Typical Vf | Notes |
      |---|---|---|
      | Silicon signal or rectifier (1N4148, 1N400x families) | 0.6 to 0.7 V at low current, up to about 1 V at high current | General purpose |
      | Schottky | 0.2 to 0.45 V | Lower loss and very fast, but more reverse leakage |
      | LED, red | about 1.8 to 2.2 V | Vf rises with the energy of the colour |
      | LED, green (traditional) / yellow | about 2.0 to 2.4 V | |
      | LED, blue / white / "pure" green | about 2.8 to 3.4 V | |

      These are typical ranges. The datasheet for the specific part gives Vf at a stated current.

      What about the other direction? Reverse-biased, a diode blocks. It passes only a tiny leakage current, up to
      its **reverse breakdown voltage**.

      A **zener diode** is built to break down at a precise, low voltage (3.3 V, 5.1 V and so on) and to survive it.
      You use it backwards on purpose, with a series resistor, and it clamps a node to that voltage. That makes it
      useful as a crude reference, or to protect an input from over-voltage. It is not a substitute for a regulator
      when real current is needed.`,

      `## The flyback diode: giving the coil current a path

      Now we can fix the relay. Put a diode across the coil, with its cathode to the positive supply and its anode to
      the switched end. In normal operation it's reverse-biased and does nothing.

      When the transistor switches off, the coil pushes its switched end upward, as before. This time, as soon as
      that end rises one diode drop above the supply, the diode conducts. The coil current now has a path: round
      through the diode and back into the coil.

      The current circulates and dies away as the coil's resistance turns the stored energy into heat. The
      transistor never sees more than the supply plus about 0.7 V.`,

      {
        t: 'figure',
        svg: figFlyback,
        caption: `A flyback diode gives the coil current somewhere to go when the switch opens. Notice that the diode points "against" the supply, with its cathode to positive.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A relay coil carries 50 mA, and a flyback diode is fitted across it. The transistor switches off. What does the coil current do next?',
            kind: 'circuit',
            choices: [
              {
                t: 'It circulates through the diode and decays',
                ok: true,
                why: `The coil's current can't change instantly, so it carries on round the loop through the diode. The coil's resistance then turns the stored energy into heat, and the current dies away.`,
              },
              {
                t: 'It stops at once, because the switch opened',
                why: `An inductor's current can't jump to zero. Opening the switch removes one path, and the coil drives its current through whatever path remains.`,
              },
              {
                t: 'It reverses and flows back into the supply',
                why: `An inductor opposes any change in its current, and a reversal would be the largest change of all.`,
              },
              {
                t: 'It rises above 50 mA as the voltage spikes',
                why: `The coil's voltage rises only as far as it must to keep the existing current going. Nothing supplies extra energy to increase it.`,
              },
            ],
          },
        ],
      },

      {
        t: 'callout',
        kind: 'mistake',
        md: `**Fitting the flyback diode the other way round.** With its anode to the supply, the diode conducts whenever the transistor is on, and that shorts the supply through the transistor. The diode must be reverse-biased in normal operation. Say it aloud while you build: "band to plus".`,
      },

      {
        t: 'callout',
        kind: 'safe',
        md: `**Check a flyback diode before it goes in.** A reversed flyback diode shorts the supply through the transistor the first time the transistor turns on. Before you solder the diode, put the meter's diode-test range across it: one way it shows a forward drop (around 0.6 to 0.7 V for a silicon diode), the other way it shows nothing. Note which end is the band, then fit it band to plus. Test before fitting, because once the diode is across the coil the meter also sees the coil's low resistance. For the first power-up of a new driver, a current-limited supply keeps a wiring mistake from destroying the transistor.`,
      },

      `## LEDs and why they need a resistor

      An LED is a diode that emits light. Like any diode, once it reaches its forward voltage, a small increase in
      voltage produces a very large increase in current. Around the operating point, one or two tenths of a volt more
      can multiply the current several times over (the I-V curve in the LED's datasheet shows how steep it is).

      Compare that with a resistor, where 10 % more voltage gives exactly 10 % more current. A supply that is "about
      right" for a resistor is fine. The same supply across an LED is either too low to light it or high enough to
      overdrive it, and the boundary moves with temperature and from part to part.

      So if all you do is apply a voltage, there's no stable operating point. Something else has to set the current,
      and the simplest way to do that is a series resistor.

      To size it, apply KVL round the loop: supply = resistor drop + LED drop. That means the resistor has
      (V supply − Vf) across it, and by Ohm's law

      **R = (V supply − Vf) / I LED**

      ## Worked example: sizing the resistor for a red LED

      Take a red LED with Vf = 2.0 V, driven from a 3.3 V GPIO at 5 mA (plenty for an indicator with a modern LED).

      Put the numbers into the formula: R = (3.3 − 2.0) / 0.005 = 260 Ω. That isn't a preferred value, so round up.
      The next E12 value up is **270 Ω**, and it gives (3.3 − 2.0) / 270 = 4.8 mA.

      Then check three limits:

      - The LED's maximum continuous current (commonly 20 mA for a 5 mm indicator, but check the datasheet). 4.8 mA
        is fine.
      - The GPIO's maximum source current, and the chip's total. You'll find both in the MCU datasheet.
      - The resistor's power: 1.3 V × 4.8 mA = 6 mW. That's trivial.`,

      {
        t: 'figure',
        caption: `Illustrative shape, not to scale: a resistor's current rises in proportion to the voltage, while an LED passes almost nothing until near Vf and then a very steep curve, where a small change in voltage gives a large change in current.`,
        svg: figLedCurve,
      },

      {
        t: 'predict',
        q: `A red LED (Vf about 2.0 V) is connected directly between a 3.3 V GPIO and ground, with no resistor. It lights. What is limiting the current?`,
        reveal: `Only things you didn't design: the internal resistance of the GPIO's output transistor (a few tens of ohms), the LED's own small series resistance, and the wiring. The pin's output voltage sags under the overload until the loop balances, often at several tens of milliamps. That may be above the pin's rated current, and above the LED's. The circuit can appear to work for a long time while both parts are being degraded. On a supply with more headroom, such as 5 V or a direct regulator output, the same mistake destroys the LED at once. "It lights" is not evidence that a circuit is correct.`,
      },

      {
        t: 'callout',
        kind: 'safe',
        md: `**Trying an LED circuit for the first time.** Start with a resistor larger than your calculation, such as 1 kΩ, which lets a red LED on 3.3 V draw only about 1.3 mA. Confirm that the LED lights and that its polarity is right, then fit the calculated value. Afterwards, measure the voltage across the resistor and work out the current from it, so you know the pin and the LED are inside their limits instead of assuming it.`,
      },

      {
        t: 'widget',
        name: 'led-resistor',
        props: { challenge: 'gpio-3v3-red' },
        caption: `Choose a resistor that lights the LED clearly while staying within the pin limit. The task takes this LED's Vf as 1.8 V (the worked example used 2.0 V). It also assumes a pin limit of 8 mA as a stand-in, so look up the real limit for your chip in its datasheet. Calculate first, then check.`,
      },

      {
        t: 'widget',
        name: 'circuit-debug',
        props: { scenario: 'no-current-limit' },
        caption: `Find the fault with the virtual multimeter. Measure before you guess.`,
      },

      {
        t: 'widget',
        name: 'circuit-debug',
        props: { scenario: 'led-reversed' },
        caption: `This LED will not light. Work out why, using voltage readings alone.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A red LED on a 3.3 V GPIO has a 270 Ω series resistor. How can you find the LED current without opening the circuit?',
            kind: 'circuit',
            choices: [
              {
                t: 'Measure across the resistor and divide by 270 Ω',
                ok: true,
                why: `The resistor's voltage and its known value give the current by Ohm's law, and the meter stays on a safe voltage range. A reading of 1.3 V would mean 4.8 mA.`,
              },
              {
                t: 'Measure across the LED and divide by 270 Ω',
                why: `The LED's voltage is its forward drop. Dividing it by the resistor's value doesn't give the current through either part.`,
              },
              {
                t: 'Put the meter, on its current range, across the LED',
                why: `On its current range a meter is nearly a short. Across the LED it diverts the current around the LED, so you measure a different circuit from the one you built.`,
              },
              {
                t: "Read the GPIO pin's voltage and divide by 270 Ω",
                why: `The pin voltage is shared between the resistor and the LED. Only the part across the resistor sets the current through it.`,
              },
            ],
          },
        ],
      },

      `## Diodes and LEDs on real hardware

      - LED polarity: the longer lead is the anode. The flat on the rim and the larger internal plate mark the
        cathode. A multimeter's diode-test range lights most red and green LEDs dimly and shows you Vf.
      - You can wire an LED from the GPIO to ground (lit when the pin is high, called "active high") or from the
        supply to the GPIO (lit when the pin is low, called "active low"). Both are correct. Many development boards
        use active low, so read the schematic.
      - **Reverse-polarity protection.** A Schottky diode in series with the supply input passes current only when
        the supply is the right way round. What you pay for that is its forward drop, around 0.3 V, and the heat
        that goes with it. For higher currents, a P-channel MOSFET does the same job with far less loss.
      - Many development boards feed USB 5 V through a Schottky diode, so that an external supply can't push current
        back into the USB port. That's why the "5V" pin often measures about 4.7 V.`,

      {
        t: 'figure',
        svg: figReverseProtect,
        caption: `A series Schottky diode for reverse-polarity protection. If the supply is connected backwards, the diode blocks and the circuit stays off.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A board draws 500 mA from a 5.0 V supply through a series protection diode. You fit a silicon rectifier that drops about 0.8 V at this current, in place of a 0.3 V Schottky. What does the board see?',
            kind: 'circuit',
            choices: [
              {
                t: '4.2 V',
                ok: true,
                why: `By KVL, the board gets 5.0 V minus the diode's 0.8 V. That's 0.5 V less than with the Schottky, which can matter for a regulator that needs headroom.`,
              },
              {
                t: '4.7 V',
                why: `That's the result with the 0.3 V Schottky. A silicon rectifier drops more at the same current.`,
              },
              {
                t: '5.0 V',
                why: `A conducting diode keeps its forward voltage across it, and that voltage is lost from what reaches the board.`,
              },
              {
                t: '5.8 V',
                why: `The diode's drop subtracts from the supply. A series part can't raise the voltage after it.`,
              },
            ],
          },
        ],
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Design choice: which diode for flyback?',
        md: `For a small relay or motor, you can put either a 1N4148 (fast, low current) or a 1N400x rectifier (slower, 1 A) across the coil. Both work, because the diode only has to carry the coil's own current briefly. Loads switched by PWM at kilohertz rates are different. There you need a Schottky or fast-recovery diode, because an ordinary rectifier takes too long to stop conducting and wastes power on every cycle. In every case, the diode's reverse voltage rating must exceed the supply, and its current rating must cover the load current.`,
      },

      {
        t: 'worked',
        title: 'Choosing and fitting a flyback diode for a 12 V relay',
        problem: `A 12 V relay with a **400 Ω** coil is switched on and off a few times a minute by a low-side transistor from a **12 V** supply. Work out the current the diode must carry, its orientation, the voltage ratings involved, and which diode type fits.`,
        steps: [
          {
            ask: 'What current does the coil carry when the relay is on?',
            md: `I = 12 V / 400 Ω = **30 mA**. At the moment of switch-off this is the current the diode takes over.`,
          },
          {
            ask: 'Which way round does the diode go?',
            md: `Cathode (band) to +12 V, anode to the switched end of the coil. While the relay is on, the diode is reverse-biased and does nothing.`,
          },
          {
            ask: 'What reverse voltage must the diode withstand, and what does the transistor see at switch-off?',
            md: `While the relay is on, the diode has 12 V across it in reverse, so its reverse rating must exceed 12 V. At switch-off the switched end is clamped one diode drop above the supply: 12 + 0.7 = **12.7 V**. The transistor must withstand that, with margin.`,
          },
          {
            ask: 'Ordinary rectifier or fast diode?',
            md: `The relay switches a few times a minute, which is nowhere near PWM rates. A 1N4148 or a 1N400x both work, as long as their datasheet ratings cover 30 mA and more than 12 V reverse.`,
          },
        ],
        takeaway: `Coil current sets the diode's current rating, the supply sets its reverse rating, and supply plus 0.7 V is what the switch has to survive. Only fast PWM changes the choice of diode type.`,
      },

      `## Harder application: too little headroom

      The red LED left 1.3 V for the resistor. Let's see what happens when there's much less. A blue LED has a
      typical Vf of 3.0 V, and it is to be driven from 3.3 V at 5 mA.`,

      {
        t: 'exercise',
        prompt: `The design uses R = (3.3 − 3.0) / 5 mA = 60 Ω. The LED actually fitted has Vf = 2.8 V, well within normal spread. What current flows, in milliamps?`,
        hints: [
          `The resistor is fixed at 60 Ω. Work out the voltage across it again, using the new Vf.`,
          `I = (3.3 − 2.8) / 60.`,
        ],
        solution: `I = 0.5 V / 60 Ω = **8.3 mA**. That's two thirds more than intended, and it came from a 0.2 V difference between parts. In the other direction, with Vf = 3.2 V, the current would be 1.7 mA, a third of the design value. Here's why. When the supply is only slightly above Vf, the resistor has almost no voltage across it, so it can't control the current. Small variations in Vf, temperature or supply become large variations in brightness. There are two fixes: drive the LED from a higher rail through a transistor, or use a constant-current driver. As a rule, leave the resistor at least 1 V.`,
        answer: { type: 'number', value: 8.33, tol: 0.2, unit: 'mA' },
      },

      {
        t: 'worked',
        title: 'A white indicator LED on a 12 V rail',
        problem: `A power indicator on a **12 V** rail uses a white LED. Its Vf can be anywhere from **2.8 V** to **3.4 V** (the typical range in this lesson's table), and you want about **10 mA**. Find the resistor, the current at both ends of the Vf range, and the resistor's power.`,
        steps: [
          {
            ask: 'What resistance gives 10 mA with Vf = 3.0 V?',
            md: `R = (12 − 3.0) V / 10 mA = **900 Ω**.`,
          },
          {
            ask: 'Which E12 value do you fit?',
            md: `Round up for a current limit. E12 goes 820, then 1000, so fit **1 kΩ**.`,
          },
          {
            ask: 'What current flows at each end of the Vf range?',
            md: `Vf = 2.8 V: (12 − 2.8) V / 1 kΩ = **9.2 mA**. Vf = 3.4 V: (12 − 3.4) V / 1 kΩ = **8.6 mA**. The two ends are only about 7 % apart.`,
          },
          {
            ask: "What is the resistor's worst-case power?",
            md: `At the higher current, 9.2 V × 9.2 mA = **85 mW**, about a third of a 0.25 W rating, so a 0.25 W part stays below half its rating.`,
          },
        ],
        takeaway: `With 9 V of headroom the resistor sets the current, and the spread in Vf hardly matters. Compare the blue LED on 3.3 V above, where 0.2 V of Vf changed the current by two thirds. Headroom is what makes a resistor a good current limiter, and the price is the power the resistor turns into heat.`,
      },

      {
        t: 'refs',
        items: [
          {
            title: 'onsemi: 1N4148 / 1N914 small signal diode datasheet',
            url: 'https://www.onsemi.com/pdf/datasheet/1n914-d.pdf',
            note: 'forward voltage against current curves',
          },
          {
            title: 'Texas Instruments: Reverse Current/Battery Protection Circuits (SLVA139)',
            url: 'https://www.ti.com/lit/an/slva139/slva139.pdf',
            note: 'diode and MOSFET reverse-polarity protection compared',
          },
          {
            title: 'TE Connectivity: Coil Suppression Can Reduce Relay Life (application note 13C3264)',
            url: 'https://www.te.com/commerce/DocumentDelivery/DDEController?Action=srchrtrv&DocNm=13C3264_AppNote&DocType=CS&DocLang=EN',
            note: 'how flyback diodes affect relay release; URL not load-tested from this environment',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Current is flowing in a motor winding when its switch opens. With no flyback diode, what happens at the switch?',
        kind: 'circuit',
        choices: [
          {
            t: 'The voltage across the switch rises far above the supply',
            ok: true,
            why: `The winding forces its current to continue. With no path available, the voltage rises until one is created through the switch itself.`,
          },
          {
            t: 'The current stops instantly and the voltage falls to zero',
            why: `An inductor can't change its current instantly. Forcing it to try is exactly what generates the spike.`,
          },
          {
            t: 'The voltage across the switch equals the supply and stays there',
            why: `That would be true of a resistive load. A coil adds its own generated voltage on top of the supply.`,
          },
        ],
      },
      {
        q: 'A flyback diode across a relay coil fed from +12 V must be fitted with:',
        kind: 'circuit',
        choices: [
          {
            t: 'Cathode to +12 V, anode to the transistor side of the coil',
            ok: true,
            why: `This way round it is reverse-biased while the relay is on, and it conducts only when the switched end rises above the supply.`,
          },
          {
            t: 'Anode to +12 V, cathode to the transistor side of the coil',
            why: `In this orientation the diode conducts whenever the transistor is on, which places a forward-biased diode straight across the supply.`,
          },
          {
            t: 'Either way; diodes across coils are not polarity sensitive',
            why: `A diode conducts in one direction only. One orientation protects, and the other shorts the supply.`,
          },
        ],
      },
      {
        q: 'A green LED with Vf = 2.2 V is to run at 10 mA from 5 V. The series resistor should be about:',
        kind: 'circuit',
        choices: [
          {
            t: '280 Ω',
            ok: true,
            why: `The resistor sees 5 − 2.2 = 2.8 V, and 2.8 V / 10 mA = 280 Ω. In practice you'd fit 330 Ω, or 270 Ω if slightly more current is acceptable.`,
          },
          {
            t: '500 Ω',
            why: `This uses the whole supply voltage. The LED takes its forward voltage first, and the resistor only gets what remains.`,
          },
          {
            t: '220 Ω',
            why: `This divides the forward voltage by the current. The resistor value comes from the voltage across the resistor, which is a different voltage from the one across the LED.`,
          },
        ],
      },
      {
        q: 'Why can you not set LED brightness by choosing a supply voltage equal to its forward voltage and omitting the resistor?',
        kind: 'concept',
        choices: [
          {
            t: 'Near Vf, a tiny change in voltage or temperature changes the current greatly',
            ok: true,
            why: `The diode curve is very steep. Something with a gentler voltage-to-current relation has to be in series to set the current.`,
          },
          {
            t: 'LEDs need an alternating voltage to emit light, and a fixed supply provides only DC',
            why: `LEDs emit light on a steady forward current. They are DC devices.`,
          },
          {
            t: 'The LED would not light at all with exactly Vf across it',
            why: `It would conduct. The trouble is that the current would be uncontrolled, and it would drift with temperature and from part to part.`,
          },
        ],
      },
      {
        q: 'A board is protected with a series Schottky diode that drops 0.3 V and carries 800 mA. How much power does the diode dissipate?',
        kind: 'circuit',
        choices: [
          {
            t: '0.24 W',
            ok: true,
            why: `P = V × I = 0.3 V × 0.8 A. That's enough to warm a small surface-mount diode noticeably.`,
          },
          {
            t: '2.67 W',
            why: `This divides current by voltage. Power is the product of the voltage across the part and the current through it.`,
          },
          {
            t: 'Nothing, because a conducting diode has no resistance',
            why: `A conducting diode keeps its forward voltage across it, and voltage times current is dissipated as heat.`,
          },
        ],
      },
      {
        q: 'A zener diode rated 3.3 V is placed from an input pin to ground, cathode to the pin, with a series resistor before it. What is it for?',
        kind: 'concept',
        choices: [
          {
            t: 'Clamping the pin to about 3.3 V if the incoming voltage goes higher',
            ok: true,
            why: `Connected in reverse, the zener breaks down at its rated voltage, and the series resistor absorbs the excess.`,
          },
          {
            t: 'Blocking current from flowing into the pin when the input is high',
            why: `A diode from pin to ground is in parallel with the pin, so it can't block anything that is in series.`,
          },
          {
            t: 'Regulating the 3.3 V supply for the whole board',
            why: `A zener and resistor waste power and regulate poorly when the load varies. They suit signals and references, and they don't suit supplies.`,
          },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ 6 */
  {
    id: 'elec-transistors',
    title: 'Transistors and MOSFETs as switches',
    minutes: 55,
    summary: `How to use a small current or voltage from a GPIO to control a load the pin could never drive.`,
    skills: ['elec-transistor-switch', 'elec-flyback'],
    blocks: [
      `## Why a GPIO needs a transistor to switch a load

      A GPIO can supply a few milliamps at 3.3 V. Now look at what real loads want: a small motor needs 300 mA at
      6 V, a relay coil 70 mA at 5 V, an LED strip 2 A at 12 V. The pin can supply neither the current nor the
      voltage.

      What you need is a part that lets the pin *control* a current without *carrying* it. A transistor used as a
      switch does that, and you need one for any load beyond the pin's ratings.`,

      `## The switch model: fully on or fully off

      Used as a switch, a transistor has two states:

      - **off**: no current flows through the load path, and the full supply voltage appears across the transistor
      - **fully on**: the transistor looks like a closed contact with a very small voltage across it, and almost the
        full supply appears across the load

      In both states the transistor dissipates little power. Remember P = V × I: when it's off the current is zero,
      and when it's on the voltage is near zero.

      The danger is in between. A half-on transistor has substantial voltage *and* current at the same time, so it
      gets hot. Your design task is to guarantee "fully on".

      ## Low-side switching: the transistor goes below the load

      Where does the transistor go? The usual arrangement puts it between the load and ground, with the load's other
      end tied to its supply. This is called **low-side** switching.

      The advantage is that the control signal is referenced to ground, the same ground as the microcontroller. That
      lets a 3.3 V GPIO switch a 12 V or 24 V load. The load supply and the logic supply may be different voltages.
      Their grounds must be connected.`,

      {
        t: 'check',
        questions: [
          {
            q: 'A transistor switches a 12 V, 1 A load. Fully on, it drops 0.2 V. During a slow transition it spends time with 6 V across it and 0.5 A through it. How much does the transistor dissipate in each state?',
            kind: 'circuit',
            choices: [
              {
                t: '0.2 W fully on, 3 W halfway',
                ok: true,
                why: `P = V × I for the transistor itself: 0.2 V × 1 A = 0.2 W, and 6 V × 0.5 A = 3 W. Halfway is fifteen times hotter, even with half the current.`,
              },
              {
                t: '12 W fully on, 3 W halfway',
                why: `Fully on, almost all of the 12 V is across the load. The transistor itself has only 0.2 V across it, and that's the voltage its own power depends on.`,
              },
              {
                t: '0.2 W fully on, 0.1 W halfway',
                why: `This multiplies the on-state drop by the halfway current. Halfway, the voltage across the transistor has risen to 6 V, so that's the voltage to use.`,
              },
              {
                t: 'Both near zero, since a switch wastes nothing',
                why: `An ideal switch wastes nothing. A real one has a small voltage across it when on, and both voltage and current at once in between.`,
              },
            ],
          },
        ],
      },

      `## The BJT (NPN) switch

      The first of the two transistor types is the bipolar junction transistor, or **BJT**. It has three terminals: a
      **base**, a **collector** and an **emitter**. A small current into the base allows a larger current to flow from
      collector to emitter. The ratio between them is the current gain, hFE (or β). It's typically 100 to 300 for a
      small-signal part, but it depends strongly on current and temperature.

      The base-emitter junction is a diode, so it drops about 0.7 V when it conducts. That means the base needs a
      **series resistor** to set the base current, for the same reason an LED needs one.

      To use the BJT as a switch you drive it into **saturation**. That means you supply more base current than the
      gain would require, so the collector voltage falls as low as it can go. That lowest voltage is VCE(sat),
      typically 0.1 to 0.3 V.

      How much base current is enough? Datasheets specify VCE(sat) at a forced ratio of IC / IB = 10. If you design
      for a ratio of 10 to 20, you guarantee saturation whatever the gain of the individual part.

      **Calculating the base resistor**

      1. Find the load current IC (from the load's datasheet or Ohm's law).
      2. Choose the base current: IB = IC / 10 (strong saturation) to IC / 20.
      3. Size the resistor: RB = (V GPIO − VBE) / IB, with VBE ≈ 0.7 V.
      4. Check that IB is within the GPIO's current limit.`,

      {
        t: 'figure',
        svg: figNpn,
        caption: `An NPN low-side switch. The base resistor sets IB, and the collector carries the load current IC. The diode is there because the load is a coil.`,
      },

      `### Worked example: driving a 5 V relay from a 3.3 V pin

      Let's run those four steps for a 5 V relay with a 70 Ω coil, driven from a 3.3 V GPIO with a general-purpose
      NPN transistor.

      - Load current: IC = 5 V / 70 Ω ≈ 71 mA
      - Base current: IB = IC / 20 ≈ 3.6 mA
      - Base resistor: RB = (3.3 − 0.7) / 3.6 mA = 722 Ω. Fit **680 Ω**, which gives IB = 3.8 mA.
      - GPIO check: 3.8 mA is modest for most microcontrollers, but confirm it against the datasheet.
      - Transistor check: IC must be below the part's maximum collector current with margin, and the collector must
        withstand the supply voltage.
      - Flyback diode across the coil: required. The load is a coil, as in the previous lesson.`,

      {
        t: 'check',
        questions: [
          {
            q: 'The relay in the worked example is replaced by a 5 V relay with a 35 Ω coil. The 680 Ω base resistor stays. Is the transistor still driven correctly?',
            kind: 'circuit',
            choices: [
              {
                t: 'No: refit about 330 Ω',
                ok: true,
                why: `IC = 5 V / 35 Ω ≈ 143 mA, and 143 / 3.8 ≈ 37, outside the forced ratio of 10 to 20. IC / 20 ≈ 7.1 mA needs about 364 Ω, and 330 Ω gives 7.9 mA, a ratio of 18. Then check 7.9 mA against the GPIO's limit.`,
              },
              {
                t: 'Yes: IB is unchanged',
                why: `The base current is the same, but the collector current has doubled. The forced ratio that guarantees saturation now sits well outside the design range.`,
              },
              {
                t: 'No: refit about 1.4 kΩ',
                why: `A heavier load needs more base current, which means a smaller base resistor. A larger one moves the transistor further from saturation.`,
              },
              {
                t: 'Yes: an hFE of 100 covers it',
                why: `Gain varies strongly with current, temperature and the individual part. Designing to a forced ratio of 10 to 20 is what removes that uncertainty.`,
              },
            ],
          },
        ],
      },

      {
        t: 'widget',
        name: 'transistor-switch',
        props: { type: 'npn' },
        caption: `Vary the base resistor. Watch for the point where the transistor leaves saturation and starts to heat.`,
      },

      {
        t: 'exercise',
        prompt: `An NPN transistor must switch a 200 mA load from a 3.3 V GPIO. Using a forced ratio IC / IB = 20 and VBE = 0.7 V, what base resistor does the calculation give, in ohms?`,
        hints: [
          `Find the base current first: IB = 200 mA / 20.`,
          `The resistor has the GPIO voltage minus VBE across it.`,
        ],
        solution: `IB = 10 mA. RB = (3.3 − 0.7) V / 10 mA = **260 Ω**. You'd fit 270 Ω (IB = 9.6 mA) or 220 Ω. Now for the important check: 10 mA from one GPIO may be more than you want to take, and on some microcontrollers it may approach the pin's rating. This is where a BJT starts to be the wrong tool. A MOSFET needs no steady drive current at all.`,
        answer: { type: 'number', value: 260, tol: 6, unit: 'Ω' },
      },

      `## The MOSFET switch

      The second transistor type is the **MOSFET**. An N-channel MOSFET has a **gate**, a **drain** and a **source**.
      The gate is insulated from the rest of the device, and it acts as one plate of a small capacitor.

      A *voltage* between gate and source (VGS) creates a conducting channel between drain and source. No steady gate
      current flows, which is the big difference from the BJT. Once it's on, the channel behaves as a small
      resistance, **RDS(on)**.

      For a low-side switch you connect the source to ground, the drain to the load, and the gate to the GPIO.

      ### Threshold voltage is not the turn-on voltage

      This is the single most common mistake in choosing a MOSFET. The datasheet lists **VGS(th)**, the gate
      threshold voltage. It's defined as the gate voltage at which the device *only begins* to conduct: typically
      250 µA or 1 mA of drain current. It's the point where the MOSFET stops being off. It says nothing about how
      well the part conducts amps.

      So what does tell you whether the MOSFET is fully on? The **RDS(on)** line of the datasheet, which is always
      given *at a stated VGS*. For a 3.3 V GPIO you need a part whose RDS(on) is specified at a gate voltage you can
      actually supply: VGS = 2.5 V, or lower.

      Be careful with parts described as "logic level". They're often specified only at 4.5 V or 5 V. That's logic
      level for 5 V logic, and it isn't logic level for 3.3 V.

      | Datasheet says | Means for a 3.3 V GPIO |
      |---|---|
      | VGS(th) = 1 to 2.5 V; RDS(on) given at 10 V only | Not suitable. Will be partly on, resistive and hot |
      | RDS(on) given at 4.5 V and 10 V | Marginal to unsuitable. No guarantee at 3.3 V |
      | RDS(on) given at 2.5 V (and often 1.8 V) | Suitable. Use the 2.5 V figure for your loss calculation |

      The power lost in a conducting MOSFET is **P = I² × RDS(on)**.`,

      {
        t: 'predict',
        q: `A MOSFET datasheet lists VGS(th) max = 2.5 V and RDS(on) = 0.05 Ω at VGS = 10 V. You drive its gate from a 3.3 V GPIO to switch a 2 A load. What do you expect?`,
        choices: [
          {
            t: 'It works properly: 3.3 V is above the 2.5 V threshold, so the MOSFET is fully on',
            why: `Above threshold means "no longer off". At that point the datasheet promises only a fraction of a milliamp, which is a long way from 2 A.`,
          },
          {
            t: 'It conducts poorly: the load is under-powered and the MOSFET gets hot',
            ok: true,
            why: `Yes. The 0.05 Ω figure is only promised with 10 V on the gate. At 3.3 V the device is barely past threshold.`,
          },
          {
            t: 'It does not conduct at all, because 3.3 V is far below the 10 V in the datasheet',
            why: `The gate is above threshold, so some current flows. The problem is that the channel is nowhere near fully formed.`,
          },
        ],
        reveal: `There is only 0.8 V of drive beyond a worst-case threshold. With that little, the channel resistance might be several ohms, and it varies widely between individual parts. At 2 A, even 1 Ω means 4 W in a small package. The MOSFET overheats, and the load sees a reduced voltage. The fix is a part with RDS(on) specified at VGS = 2.5 V, or a gate driver that provides a higher gate voltage.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A datasheet gives RDS(on) = 0.03 Ω at VGS = 4.5 V and 0.05 Ω at VGS = 2.5 V. The MOSFET switches 2 A from a 3.3 V GPIO. What conduction loss should you design for?',
            kind: 'circuit',
            choices: [
              {
                t: '0.2 W',
                ok: true,
                why: `Use the figure at a gate voltage you can guarantee, 2.5 V. P = I² × RDS(on) = 2² × 0.05 = 0.2 W.`,
              },
              {
                t: '0.12 W',
                why: `This uses the 4.5 V figure. The GPIO can't supply 4.5 V, so that resistance isn't promised in your circuit.`,
              },
              {
                t: '0.1 W',
                why: `This multiplies the current by the resistance once. Conduction loss goes with the square of the current.`,
              },
              {
                t: 'Unknown at 3.3 V',
                why: `The datasheet gives a figure at 2.5 V, which is below what the pin supplies, so a safe estimate is available.`,
              },
            ],
          },
        ],
      },

      `### The other two resistors around the gate

      A working MOSFET switch has two more resistors, and each one solves a specific problem.

      **Gate pull-down (10 kΩ to 100 kΩ, gate to ground).** While the microcontroller is in reset, booting or being
      programmed, most of its pins are high-impedance inputs (the datasheet lists each pin's state at reset). So for
      a while nothing is driving the gate. A MOSFET gate connected to nothing holds whatever stray charge reaches it.
      The motor may run, or the MOSFET may sit half-on and overheat.

      The pull-down guarantees "off" until the firmware takes control. Do not rely on the internal pull-down of the
      MCU pin: it isn't active before the firmware configures it.

      **Gate series resistor (about 100 Ω, GPIO to gate).** The gate is a capacitor. Charging it draws a brief
      current spike from the pin, and the gate capacitance together with the wiring inductance can ring. A small
      series resistor limits the spike and damps the ringing. It slows the switching slightly, which only matters
      for fast PWM.`,

      {
        t: 'figure',
        caption: `Illustrative timeline, not to scale: while the pin is undriven during reset and boot, only the gate pull-down gives the MOSFET a defined off level.`,
        svg: figGateTiming,
      },

      {
        t: 'figure',
        svg: figLowSide,
        caption: `The complete low-side MOSFET switch. Rg limits the gate charging current, Rpd holds the gate low while the GPIO isn't driven, and the diode handles the inductive kick from the motor.`,
      },

      {
        t: 'worked',
        title: 'Checking the gate resistors against the pin',
        problem: `A low-side MOSFET switch uses **Rg = 100 Ω** from a **3.3 V** GPIO to the gate and **Rpd = 10 kΩ** from the gate to ground. Find the steady current the pin supplies while the switch is on, the gate voltage the MOSFET actually gets, and the peak current at the moment the pin switches high.`,
        steps: [
          {
            ask: 'With the gate charged, what steady current flows from the pin?',
            md: `No steady current enters the gate, so the pin feeds Rg and Rpd in series: 3.3 V / 10.1 kΩ = **0.33 mA**.`,
          },
          {
            ask: 'What voltage reaches the gate?',
            md: `Rg and Rpd form a divider: 3.3 × 10 / 10.1 = **3.27 V**. Only 33 mV is lost in Rg.`,
          },
          {
            ask: 'At the instant the pin switches high, what limits the current?',
            md: `The gate is a capacitor at 0 V, and a capacitor's voltage can't jump, so at that instant the whole 3.3 V is across Rg: 3.3 V / 100 Ω = **33 mA**. It falls away as the gate charges.`,
          },
          {
            ask: 'What happens if you make Rg much larger to cut that peak?',
            md: `The gate charges more slowly (a larger RC time constant), so the MOSFET spends longer partly on at every switch. That costs heat, which matters most for fast PWM. 100 Ω keeps the peak brief and limited without slowing an on/off switch noticeably.`,
          },
        ],
        takeaway: `The pull-down sets a small steady current and barely lowers the gate voltage. The series resistor sets the peak at each switch. Check both against the pin's limits before you build.`,
      },

      {
        t: 'callout',
        kind: 'safe',
        md: `**Bringing up a new switch stage.** Try it first with a load that can't do harm if it switches unexpectedly, such as a resistor or a small lamp in place of the motor, and from a current-limited supply if you have one. Hold the microcontroller in reset and check that the load stays off, then check again while you program it: those are the windows when only the pull-down holds the gate. Connect the real motor only when the stage behaves through reset, programming and normal running.`,
      },

      {
        t: 'widget',
        name: 'transistor-switch',
        props: { type: 'nmos', challenge: 'motor' },
        caption: `Make the motor run from a 3.3 V GPIO without overheating the transistor or leaving it unprotected.`,
      },

      {
        t: 'callout',
        kind: 'mistake',
        md: `**Choosing a MOSFET by its threshold voltage, or by the phrase "logic level" on a shop page.** Read the RDS(on) row of the datasheet and find the lowest VGS at which it is specified. If that voltage is higher than your GPIO's guaranteed high output, the part is not specified for your design. That stays true whatever works on the bench with one sample.`,
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Design choice: BJT or MOSFET?',
        md: `**BJT:** it's cheap, and it turns on predictably at 0.7 V, so it works from any logic voltage. The costs are that it needs continuous base current (IC / 10 to IC / 20) and drops 0.1 to 0.3 V. It's good up to a few hundred milliamps. **MOSFET:** it needs no steady drive current and has very low loss at high currents. The costs are that you must choose it for the gate voltage you have available, and the gate needs a pull-down. Prefer a suitable MOSFET above about 100 mA, or wherever battery life matters. A BJT is fine for a small relay or a buzzer.`,
      },

      `## High-side switching: when the load must stay grounded

      Sometimes the load has to stay connected to ground, and you switch the *supply* side instead. One example is
      cutting power to a sensor whose signal pins would otherwise be back-fed. Another is a load whose case is
      grounded.

      An N-channel MOSFET is awkward here. Its source would sit at the load voltage, so to keep VGS positive you'd
      have to drive the gate *above* the supply. The usual answer is a **P-channel MOSFET**, with its source to the
      supply and its drain to the load. It turns on when its gate is pulled *below* its source.

      How you drive it depends on which supply you're switching.

      - If the switched supply equals the logic supply (3.3 V), a GPIO can drive the P-MOSFET gate directly. Low is
        on and high is off, with a pull-up from gate to source so that it defaults to off.
      - If the switched supply is higher than the logic supply (12 V), a GPIO high of 3.3 V still leaves the gate
        8.7 V below the source, and the P-MOSFET stays on. So you add a small NPN or N-MOSFET to pull the gate down,
        with a pull-up to the 12 V rail to turn the P-MOSFET off. Check the P-MOSFET's maximum VGS.

      | | Low-side (N-channel) | High-side (P-channel) |
      |---|---|---|
      | Drive from 3.3 V logic | Direct | Direct only if switching the logic rail itself |
      | Load when off | Still connected to its supply; floats near supply voltage | Fully disconnected from supply, sits at ground |
      | Ground of the load | Lifted slightly by the switch drop | Solid |
      | Use when | Motors, relays, LED strips, most loads | Powering down modules and sensors, grounded loads |`,

      {
        t: 'worked',
        title: 'Driving a P-channel switch on a 12 V rail',
        problem: `A 12 V module is switched on the high side by a P-channel MOSFET, source to **12 V**, with a **10 kΩ** pull-up from gate to source. A small NPN, driven from a **3.3 V** GPIO through a base resistor, pulls the gate down to turn the module on. Its VCE(sat) is about **0.2 V**, and VBE is about **0.7 V**. Find the NPN's collector current, a base resistor for a forced ratio of 10, and the P-MOSFET's VGS when it is on and off.`,
        steps: [
          {
            ask: 'When the NPN is on, what collector current flows?',
            md: `The pull-up has 12 − 0.2 = 11.8 V across it: 11.8 V / 10 kΩ = **1.18 mA**.`,
          },
          {
            ask: 'What base resistor gives IC / IB = 10?',
            md: `IB = 1.18 mA / 10 = 0.118 mA. RB = (3.3 − 0.7) V / 0.118 mA = **22 kΩ**, which is a standard value. The GPIO supplies only 0.12 mA.`,
          },
          {
            ask: "What is the P-MOSFET's VGS when it is on?",
            md: `Gate at 0.2 V, source at 12 V: VGS = 0.2 − 12 = **−11.8 V**. Before you build, check that against the maximum VGS in the P-MOSFET's datasheet. A part rated for less is overstressed every time it turns on.`,
          },
          {
            ask: 'And when the GPIO is low?',
            md: `The NPN is off, and the pull-up holds the gate at the source voltage: VGS = **0 V**, so the P-MOSFET is off and the module is unpowered.`,
          },
        ],
        takeaway: `The drive currents are tiny. The check that matters is the gate-to-source voltage: on a 12 V rail the full swing appears across the P-MOSFET's gate, so its maximum VGS rating decides whether this circuit is safe.`,
      },

      `## Harder application: how hot does the MOSFET get?`,

      {
        t: 'exercise',
        prompt: `A MOSFET with RDS(on) = 0.045 Ω at VGS = 2.5 V switches a 12 V LED strip drawing 3 A, driven from a 3.3 V GPIO. How much power does the MOSFET dissipate when on, in watts?`,
        hints: [
          `When it's on, the MOSFET looks like a resistor of value RDS(on). Which power formula uses current and resistance?`,
          `P = I² × R.`,
        ],
        solution: `P = 3² × 0.045 = **0.405 W**. The voltage lost is 3 A × 0.045 Ω = 0.135 V, about 1 % of the supply. Is 0.4 W acceptable? That depends on the package. Take the junction-to-ambient thermal resistance from the datasheet and estimate the temperature rise (rise = P × θJA). In a small SOT-23 package this could be a rise of the order of 100 °C, which is too much, so you'd need a larger package or a lower-resistance part. RDS(on) also increases as the part heats, so leave margin.`,
        answer: { type: 'number', value: 0.405, tol: 0.01, unit: 'W' },
      },

      {
        t: 'callout',
        kind: 'safe',
        md: `**Confirm "fully on" by measurement before you trust a MOSFET at full load.** With the load running, measure the voltage from drain to source. It should be close to I × RDS(on): for the LED strip above, 3 A × 0.045 Ω = 0.135 V. A reading of a volt or more means the part is only partly on and is dissipating many times the calculated power, so switch off before it overheats and check the gate voltage and the part choice. Take the reading at the start and again after a few minutes, because RDS(on) rises as the part warms.`,
      },

      {
        t: 'refs',
        items: [
          {
            title: 'Infineon: MOSFET basics application note (AN_201611_PL11_010, "Datasheet explanation")',
            url: 'https://www.infineon.com/dgdl/Infineon-MOSFET_OptiMOS_datasheet_explanation-AN-v01_00-EN.pdf?fileId=db3a30433b47825b013b6b8c6a3424c4',
            note: 'how to read VGS(th), RDS(on) and the transfer curves; URL not load-tested from this environment',
          },
          {
            title: 'onsemi: 2N3904 general purpose NPN datasheet',
            url: 'https://www.onsemi.com/pdf/datasheet/2n3903-d.pdf',
            note: 'see VCE(sat) specified at IC/IB = 10',
          },
          {
            title: 'Texas Instruments: Understanding MOSFET data sheets (SLYT664 series)',
            url: 'https://www.ti.com/lit/an/slyt664/slyt664.pdf',
            note: 'what the datasheet numbers do and do not guarantee',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Why is a transistor used as a switch designed to be either fully on or fully off, never in between?',
        kind: 'concept',
        choices: [
          {
            t: 'In between, it has both voltage across it and current through it, so it heats',
            ok: true,
            why: `Power is voltage times current. When it's off, the current is zero. When it's fully on, the voltage is near zero. Halfway, neither is.`,
          },
          {
            t: 'A transistor cannot physically operate at any point between fully on and fully off',
            why: `It can, and amplifiers rely on it. Switches avoid the intermediate region because of the heat it produces.`,
          },
          {
            t: 'The load would receive an alternating current instead of DC',
            why: `A partly on transistor passes a reduced DC current. Nothing about it creates an alternating voltage.`,
          },
        ],
      },
      {
        q: 'A 3.3 V GPIO drives an NPN base through 1 kΩ. Roughly what base current flows?',
        kind: 'circuit',
        choices: [
          {
            t: '2.6 mA',
            ok: true,
            why: `The base-emitter junction takes about 0.7 V, which leaves 2.6 V across the 1 kΩ resistor.`,
          },
          {
            t: '3.3 mA',
            why: `This ignores the base-emitter drop. The junction behaves as a diode and takes its forward voltage first.`,
          },
          {
            t: '0.7 mA',
            why: `This puts the junction voltage across the resistor. The resistor gets what remains after the junction drop.`,
          },
        ],
      },
      {
        q: 'Two MOSFETs are candidates for a 3.3 V GPIO. Part A: VGS(th) 0.5–1.0 V, RDS(on) specified at 2.5 V and 4.5 V. Part B: VGS(th) 1–2 V, RDS(on) specified at 4.5 V and 10 V. Choose:',
        kind: 'circuit',
        choices: [
          {
            t: 'Part A, because its RDS(on) is specified at 2.5 V',
            ok: true,
            why: `The RDS(on) specification at 2.5 V is the manufacturer's statement that the part is fully on at that drive.`,
          },
          {
            t: 'Part B, because 3.3 V is above its 2 V maximum threshold',
            why: `Clearing the threshold only guarantees microamps to a milliamp of drain current. How well it conducts at 3.3 V isn't specified.`,
          },
          {
            t: 'Either, since both thresholds are below 3.3 V',
            why: `The threshold marks where conduction begins. It doesn't mark where the channel reaches its low rated resistance.`,
          },
        ],
      },
      {
        q: 'What is the gate pull-down resistor on a low-side MOSFET for?',
        kind: 'circuit',
        choices: [
          {
            t: 'Keeping the MOSFET off while the GPIO is high-impedance during reset and boot',
            ok: true,
            why: `An undriven gate holds stray charge. The resistor gives it a defined off level until the firmware drives the pin.`,
          },
          {
            t: 'Limiting the current that flows through the load when the MOSFET is on',
            why: `The load current flows from drain to source. A resistor from gate to ground isn't in that path.`,
          },
          {
            t: 'Protecting the MOSFET from the inductive kick of the load',
            why: `Inductive kick appears at the drain, and a diode across the load deals with it. Nothing on the gate does.`,
          },
        ],
      },
      {
        q: 'A 12 V fan is low-side switched by an N-MOSFET from an ESP32-class board powered by USB. The fan has its own 12 V supply. Which connection is essential?',
        kind: 'circuit',
        choices: [
          {
            t: 'The 12 V supply ground joined to the board ground',
            ok: true,
            why: `The gate voltage is measured relative to the source, which is on the 12 V supply ground. Without a shared ground, the gate has no reference.`,
          },
          {
            t: 'The 12 V positive joined to the board 5 V pin',
            why: `Joining different supply rails forces 12 V onto 5 V parts and destroys them. Only the grounds are common.`,
          },
          {
            t: 'No connection between the supplies; they must stay isolated',
            why: `With no common reference, the GPIO voltage means nothing to the MOSFET, and the gate floats relative to the source.`,
          },
        ],
      },
      {
        q: 'You need to cut power to a 3.3 V sensor module from a 3.3 V MCU so it draws nothing in sleep. Which switch suits best?',
        kind: 'arch',
        choices: [
          {
            t: 'A P-channel MOSFET in the supply line, with a gate pull-up to 3.3 V',
            ok: true,
            why: `High-side switching removes the supply while keeping the sensor ground solid, and a P-MOSFET on the logic rail can be driven directly.`,
          },
          {
            t: 'An N-channel MOSFET in the sensor supply line, gate driven by the GPIO',
            why: `With its source at the load, an N-MOSFET needs a gate voltage above the rail to stay on, and a GPIO on the same rail can't give it that.`,
          },
          {
            t: 'An N-channel MOSFET in the sensor ground line, gate driven by the GPIO',
            why: `Lifting the ground leaves the sensor tied to 3.3 V, and its signal pins can then be back-fed through their protection diodes.`,
          },
        ],
      },
    ],
  },
] satisfies Lesson[];
