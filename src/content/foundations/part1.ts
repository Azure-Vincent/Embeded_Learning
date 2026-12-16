// Foundations, lessons 1-3: how the course works, the bench, Linux and serial devices.
// Nothing here was run on physical hardware. Shell transcripts are representative, not captured from a board.

import type { Lesson } from '../../core/types.ts';

const learning: Lesson = {
  id: 'fnd-how-to-learn',
  title: 'How this course works and how engineers learn',
  minutes: 35,
  summary:
    'Predict, attempt, explain. Why reading something is different from being able to do it, and how to read the two datasheet tables that keep your parts alive.',
  skills: ['fnd-learn-loop', 'fnd-datasheet'],
  blocks: [
    `## What a tutorial leaves out

A tutorial hands you a procedure: it tells you *what to connect*. That's enough to rebuild the tutorial's circuit,
but the next circuit you build is never exactly that one. To change anything safely you need the model behind the
procedure, which is *what limits the connection*: how much current a pin can supply, what happens to the supply
rail when you exceed it, and where the manufacturer writes those limits down.

Here's how that plays out. A tutorial circuit with an LED and a resistor on a microcontroller pin works as
described. Now you swap the LED for a small buzzer. The board can reset every time the buzzer sounds, and after a
few tries the pin can stop working for good.

Nothing in the tutorial was wrong. It gave you the connections and left out the limits.

In this lesson you'll see how to build that model on purpose, how this course checks that you have it, and how to
read the datasheet tables where a part's limits are written.`,

    `## Why reading feels like learning when it isn't

When you read a clear explanation, each sentence makes sense, so you feel you understand it. That feeling tells you
how fluent the *text* is. It tells you nothing about what you can *do*. The real test of understanding is whether
you can produce the answer with the page closed, in a situation the page didn't cover.

Three habits close that gap, and the course is built around them.

1. **Predict.** Before you run code, power a circuit or open an explanation, write down what you expect and why. A
   prediction forces you to use the model you currently have. If it's wrong, you find out exactly where.
2. **Attempt.** Do the exercise before you look at the solution, even if you do it badly. A failed attempt tells
   you which step you couldn't do, and that step is the only part of the solution you need to study.
3. **Explain.** Afterwards, say in your own words why the result came out the way it did, at the level of voltage,
   current, registers or bytes. If all you can say is "because that is how the example did it", you have a
   procedure and no model.

Experienced engineers work the same way. Before a measurement they say "I expect about 1.6 V here". If the meter
then reads 3.3 V, they've learned something in one second. Without the expectation, 3.3 V would have been a number
with nothing to compare it against.`,

    {
      t: 'check',
      questions: [
        {
          q: `You've read a worked solution for sizing an LED resistor, and every step made sense. Which next step tells you whether you could size one yourself?`,
          kind: 'concept',
          choices: [
            {
              t: 'Read the solution once more, slowly, and check that each step still makes sense to you.',
              why: `A second reading makes the text feel even more familiar. Familiarity is the feeling this section warns you about, and it says nothing about what you can produce.`,
            },
            {
              t: 'Close the page and solve a version with different numbers.',
              ok: true,
              why: `Producing the answer without the page, in a case the page didn't cover, is the test of understanding. Any step you can't do shows you exactly what to study.`,
            },
            {
              t: 'Copy the solution into your notebook word for word, so it is there when you need it later.',
              why: `A copy is useful as a reference, but writing it out uses the same recognition as reading it. It doesn't test whether you could have produced it.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'why',
      title: 'Why the course hides solutions until you try',
      md: `Every exercise keeps its solution locked until you've submitted an answer or used the hints. That's deliberate. If the solution is visible, your eyes go straight to it, it looks reasonable, and you never find out that you couldn't have produced it yourself.`,
    },

    `## How you earn progress here

The app records evidence of what you can do. It doesn't count page views.

- **Lessons** end with an assessment. If you get a question wrong, you're shown why and you can try again, but only
  your **first attempt** at each question counts. You master a lesson when at least **80%** of its questions were
  right first time. You can retake the assessment, and the app keeps your best score.
- **Sections** unlock when you've mastered 80% of the lessons in each prerequisite section, or when you pass that
  section's checkpoint test. If you already know the material, take the checkpoint and move on.
- **Labs** are recorded once you've ticked every step and passed the lab assessment, in one of two ways: *built and
  tested on real hardware*, or *completed without hardware*. You choose, and only you know which is true.
- The **skills matrix** shows, for each skill, the strongest evidence you have. The levels are: explained (you
  passed a lesson that teaches it), practised (you mastered every lesson for it and completed their exercises),
  built in a lab, or verified on hardware.

Pay attention to the difference between the last two levels. When a simulation behaves correctly, that proves your
reasoning matches the model. It doesn't prove your wiring, your power supply or your solder joints.`,

    {
      t: 'callout',
      kind: 'sim',
      title: 'Simulated results and physical results are different kinds of evidence',
      md: `The interactive tools in this course are **models**. A simulated multimeter never has a flat battery, a simulated wire never has a broken strand inside its insulation, and a simulated pin doesn't die when you overload it. Each tool states what it leaves out.

When you write up a result, say which kind it is: "simulated in the Workbench" or "measured on my board with my meter".

Nothing in this course's own material was run on physical hardware. So where a lesson says "you should see", treat that as a prediction for you to check. It isn't a measurement someone made.`,
    },

    `## Keep a lab notebook

Your memory is least reliable about exactly the details that matter in hardware: which pin, which cable, which
firmware build, what the meter read *before* you changed something. That's why engineers write these down as they
go.

A useful entry has five parts:

| Part | What you write | Example |
|---|---|---|
| Goal | What you are trying to find out | "Does the pull-up hold GPIO4 high with the button open?" |
| Setup | Enough to rebuild it: wiring, supply, firmware version, tool versions | "ESP32 dev board, 10 kΩ from GPIO4 to 3V3, firmware commit a1b2c3d" |
| Prediction | What you expect, with a number if possible | "About 3.3 V open, about 0 V pressed" |
| Observation | What actually happened, including the surprising parts | "3.28 V open; 0.02 V pressed; flickers when I touch the wire" |
| Conclusion and next step | What you now believe and what you will test next | "Works. Flicker suggests a loose jumper; replace and re-measure" |

Write the observation down even when it matches the prediction, and especially when it doesn't. The app has a
notebook (left menu, **Lab notebook**) that's stored in your browser, and you can download it as Markdown. A paper
notebook or a text file in your project's Git repository works as well. Which tool you use doesn't matter, as long
as you keep the habit.`,

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Changing three things and noting none',
      md: `Say you swap the cable, move a wire and re-flash all at once, and the dead board comes back to life. You still don't know which change fixed it. The fault will come back, and you'll be no faster at finding it the second time. Change one thing, write it down, test.`,
    },

    `## Reading a datasheet: the two tables that keep parts alive

Earlier I said the manufacturer writes a part's limits down somewhere. That place is the [[Datasheet]], which is
the manufacturer's contract for the part. It's long, and on any given day you won't need most of it. But two
tables near the front decide whether your circuit survives, and beginners regularly confuse them.

The first is **[[Absolute maximum ratings]]**. These are stress limits: go beyond them and the part may be
permanently damaged. The table almost always carries a note saying that operation at these limits is *not* implied.
In other words, the manufacturer promises nothing about how the part behaves there, only that going further may
destroy it.

The second is **[[Recommended operating conditions]]**. This is the range in which every other number in the
datasheet is guaranteed. This is the table you design inside.

There's also a third table, usually called **DC characteristics** or **electrical characteristics**. It tells you
what the part does while it's inside the recommended range: what voltage counts as a logic 1 on an input, and how
far an output voltage sags when you draw current from it.`,

    {
      t: 'ascii',
      caption:
        "An illustrative excerpt. The part is invented and so are the numbers, but the layout and wording are what you'll find in most microcontroller datasheets.",
      text: `EXAMPLE-MCU (fictional)

Table 5. Absolute maximum ratings
 Symbol  Parameter                               Min    Max        Unit
 VDD     Supply voltage                          -0.3   3.9        V
 VIN     Voltage on any I/O pin                  -0.3   VDD + 0.3  V
 IIO     Current sourced or sunk by one I/O pin   -     40         mA
 SIIO    Total current, all I/O pins together     -     200        mA
 Note: Stresses beyond those listed may cause permanent damage.
       Functional operation at these conditions is not implied.

Table 6. Recommended operating conditions
 Symbol  Parameter                               Min    Typ   Max  Unit
 VDD     Supply voltage                          3.0    3.3   3.6  V
 TA      Ambient temperature                     -40     -    85   C

Table 9. DC characteristics (VDD = 3.3 V, TA = 25 C)
 Symbol  Parameter               Condition       Min        Max        Unit
 VIH     Input high voltage                      0.75*VDD   -          V
 VIL     Input low voltage                       -          0.25*VDD   V
 VOH     Output high voltage     IOH = 8 mA      VDD - 0.4  -          V
 VOL     Output low voltage      IOL = 8 mA      -          0.4        V`,
    },

    {
      t: 'figure',
      caption:
        "The supply-voltage rows of the fictional excerpt drawn on one axis. You design inside the band marked 'design here'; between 3.6 V and 3.9 V nothing is promised, and above 3.9 V the part may be damaged. Not to scale outside the marked values.",
      svg: `<svg viewBox="0 0 640 200" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<g text-anchor="middle">
<text x="285" y="40">Table 6: recommended</text>
<text x="495" y="40">Table 5: absolute max</text>
</g>
<rect x="40" y="60" width="140" height="44" fill="var(--surface)" stroke="var(--line)"/>
<rect x="180" y="60" width="210" height="44" fill="var(--ok)" fill-opacity="0.22" stroke="var(--ok)"/>
<rect x="390" y="60" width="105" height="44" fill="var(--warn)" fill-opacity="0.22" stroke="var(--warn)"/>
<rect x="495" y="60" width="105" height="44" fill="var(--bad)" fill-opacity="0.22" stroke="var(--bad)"/>
<g text-anchor="middle" font-size="13">
<text x="110" y="87">not guaranteed</text>
<text x="285" y="87">design here</text>
<text x="442" y="87">no guarantee</text>
<text x="547" y="87">may damage</text>
</g>
<g stroke="currentColor" stroke-width="1.5" fill="none">
<path d="M40 104h570"/><path d="M604 99l8 5-8 5"/>
<path d="M180 104v8M285 104v8M390 104v8M495 104v8"/>
</g>
<path d="M495 48v12" stroke="var(--bad)" stroke-width="2" fill="none"/>
<g text-anchor="middle" font-size="13">
<text x="180" y="130">3.0 V</text>
<text x="285" y="130">3.3 V (typ)</text>
<text x="390" y="130">3.6 V</text>
<text x="495" y="130">3.9 V</text>
</g>
<text x="40" y="172" fill="var(--muted)" font-size="13">Supply voltage VDD of the fictional EXAMPLE-MCU, from Tables 5 and 6 above</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `The example part runs at VDD = 3.3 V. A sensor powered from the same 3.3 V rail guarantees its output high level is at least 2.4 V. Using Table 9, will the example part's input always read that level as logic 1?`,
          kind: 'circuit',
          choices: [
            {
              t: 'Yes, because 2.4 V is well above half of the 3.3 V supply.',
              why: `Half the supply isn't the threshold this datasheet gives. A part promises a 1 only above its own VIH, and that figure is set as a fraction of VDD in Table 9.`,
            },
            {
              t: 'No: VIH is 0.75 × 3.3 V ≈ 2.48 V, above 2.4 V.',
              ok: true,
              why: `A worst-case sensor output of 2.4 V sits below the 2.475 V the input needs for a guaranteed 1. Some sensor and MCU pairs will work, and some won't, which is the kind of fault that appears only on some boards.`,
            },
            {
              t: 'Yes, because both parts share one supply, so their logic levels always match.',
              why: `A shared supply doesn't make two datasheets agree. Each part has its own guaranteed output and input levels, and you compare them row by row.`,
            },
          ],
        },
      ],
    },

    `### Worked example: may I drive this LED?

Let's use the excerpt to answer a real design question. You want to run an LED at 20 mA, for a bright indicator,
straight from an output pin of the fictional part above. Are you allowed to?

1. **Find the per-pin limit.** Table 5 says 40 mA, and 20 mA is below it. So far it looks fine.
2. **Ask which table that came from.** Table 5 is the absolute maximum table. It answers "what destroys the pin".
   It doesn't answer "what may I design for".
3. **Find the designed-for current.** Table 9 specifies the output voltage at 8 mA. That condition is the
   manufacturer telling you what load the output stage was characterised with. At 8 mA the high level is guaranteed
   to be at least 3.3 V − 0.4 V = 2.9 V.
4. **Ask what happens at 20 mA.** The datasheet doesn't say. The output transistor has resistance, so the pin
   voltage will sag further, by an amount nobody has promised. The LED will be dimmer than your calculation says,
   the pin will dissipate more heat, and you're relying on behaviour outside the contract.
5. **Decide.** Either run the LED from the pin at 8 mA or less, or switch the LED with a transistor so the pin
   supplies only a small control current. Both designs stay inside the guaranteed range.

The same reasoning explains the buzzer at the start of this lesson: its current was more than the pin and the
supply were specified for.`,

    {
      t: 'predict',
      q: `Using the excerpt above: the supply is 3.3 V. A sensor module powered from 5 V drives its output to 5 V when active. You connect that output directly to an input pin of the example part. What happens, according to the datasheet?`,
      choices: [
        {
          t: 'It reads as logic 1 and nothing else happens: 5 V is well above VIH, and a higher level only adds noise margin.',
          why: `You're right that it's above VIH, so it would read as 1. But you've only checked the table that describes behaviour. Look at what Table 5 allows on a pin.`,
        },
        {
          t: 'It exceeds the absolute maximum pin voltage, so damage is possible.',
          ok: true,
          why: `VIN max is VDD + 0.3 V = 3.6 V, so 5 V is 1.4 V beyond the stress limit. The pin would also read as logic 1, which is why this mistake so often goes unnoticed.`,
        },
        {
          t: 'It reads as logic 0, because 5 V lies outside the valid input range and out-of-range inputs are treated as low.',
          why: `Logic thresholds don't work that way: anything above VIH is a 1. What you need to ask is whether the pin survives being held there.`,
        },
      ],
      reveal: `Why is the limit written relative to VDD? Because of how the pin is built: a protection diode runs from the pin to the supply rail.

If you raise the pin more than a diode drop above VDD, that diode conducts. It pushes current into the supply rail through a structure that was never meant to carry it continuously.

The part may work for a while and fail later, which is the worst kind of fault to debug. You'll design the fix, a voltage divider or level shifter, in the Electronics section.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Measure a signal before you connect it to a pin',
      md: `The 5 V sensor above would have read as a correct logic 1, so nothing on screen would have warned you. Before you wire any module's output to a microcontroller input, power the module on its own, leave its output unconnected, and measure that output's high level against the module's ground with your meter.

If the reading is above the pin's absolute maximum (VDD + 0.3 V for the example part), don't connect it. Note the reading in your notebook, and fit a level shifter or divider first. The measurement takes a minute; a damaged input can take a week to find.`,
    },

    {
      t: 'worked',
      title: "Can one output drive another part's input?",
      problem: `Two copies of the fictional EXAMPLE-MCU sit on one board, both at VDD = 3.3 V. An output pin of chip A drives an input pin of chip B. The input draws almost no current, so the output pin's load stays well below 8 mA. Using Tables 5, 6 and 9, decide whether chip B is guaranteed to read A's high and low levels correctly, and by how much margin.`,
      steps: [
        {
          ask: 'Which rows describe what chip A promises to send?',
          md: `The output rows of Table 9: VOH ≥ VDD − 0.4 V and VOL ≤ 0.4 V, both at 8 mA. With VDD = 3.3 V, A's high level is at least 3.3 − 0.4 = **2.9 V** and its low level is at most **0.4 V**. Our load is lighter than 8 mA, so the outputs stay at least this good.`,
        },
        {
          ask: 'Which rows describe what chip B needs to receive?',
          md: `The input rows: VIH = 0.75 × VDD and VIL = 0.25 × VDD. At 3.3 V that's VIH = 0.75 × 3.3 = **2.475 V** and VIL = 0.25 × 3.3 = **0.825 V**. B is guaranteed to read a 1 above 2.475 V and a 0 below 0.825 V. Between them, it may read either.`,
        },
        {
          ask: 'Compare the worst cases. How much margin is there for the high level?',
          md: `Worst-case high from A is 2.9 V; B needs 2.475 V. The margin is 2.9 − 2.475 = **0.425 V**. Noise or a voltage drop on the wire would have to take away more than that before B could misread a 1.`,
        },
        {
          ask: 'And for the low level?',
          md: `Worst-case low from A is 0.4 V; B needs at most 0.825 V. The margin is 0.825 − 0.4 = **0.425 V** again.`,
        },
        {
          md: `Last, check the stress limits. A's output never goes above its own VDD of 3.3 V, and B's VIN maximum is VDD + 0.3 V = 3.6 V. So the connection is inside Table 5 as well. Both chips run from the same rail, inside the 3.0 V to 3.6 V of Table 6, so every number used here is guaranteed.`,
        },
      ],
      takeaway: `The connection works with 0.425 V of margin in each direction. The method carries over to any pair of parts: take the driver's worst-case output levels from its datasheet, the receiver's input thresholds from *its* datasheet, subtract, and then check the receiver's absolute maximum input voltage before you wire anything.`,
    },

    {
      t: 'exercise',
      prompt: `Still using the fictional excerpt. You want eight LEDs lit at the same time, each from its own output pin, each at the 8 mA for which VOH is specified. What total current do the I/O pins supply, in mA? Then decide whether it respects the *total* limit in Table 5.`,
      hints: [
        `Think about where the current for each LED comes from. Through which pins of the chip does all of it finally enter and leave?`,
        `The LEDs are on separate output pins, so each pin carries one LED's current. Inside the chip, though, those currents add up. That means two rows of Table 5 apply: one per pin, and one for all pins together.`,
        `Total = number of pins × current per pin. Compare the per-pin figure with the IIO row, and the total with the SIIO row.`,
      ],
      answer: {
        type: 'number',
        value: 64,
        tol: 0.5,
        unit: 'mA',
        why: '64 mA is under the 200 mA total, so both the per-pin and total limits are respected.',
      },
      solution: `8 pins × 8 mA = **64 mA**. The per-pin figure (8 mA) is inside the specified condition, and the total (64 mA) is far below the 200 mA absolute maximum for all pins together.

Why is there a total limit at all? Because all the pin currents flow through the same supply pins, ground pins and bond wires of the chip. A design can respect every per-pin limit and still exceed the total: 30 LEDs at 8 mA each come to 240 mA, for example. So always check both rows.

There's one caution about what this check proves. Table 5 is still a stress table, so "below 200 mA" only means "not in the damage region", and 64 mA is comfortably clear of it. A design that needed 190 mA would pass the same arithmetic and would still be a bad design. Look for a recommended or characterised total in the operating-conditions and DC tables, and if the datasheet gives none, keep a wide margin.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Designing to "typical"',
      md: `Datasheet tables have Min, Typ and Max columns. *Typical* describes an average part at room temperature, and it isn't guaranteed. If your circuit only works when a parameter sits at its typical value, some of the parts you buy won't work in it. Design so the circuit works at the guaranteed Min and Max.`,
    },

    {
      t: 'worked',
      title: 'Choosing a regulator from its tolerance',
      problem: `You need a 3.3 V regulator to supply the fictional EXAMPLE-MCU. Two candidates both say "3.3 V" in large type. Their datasheets guarantee the output over all rated load and temperature as follows:

- Regulator P: 3.3 V ± 3%
- Regulator Q: 3.3 V ± 10%

Which one keeps the part inside Table 6 (3.0 V to 3.6 V), and what does the choice mean for the input thresholds in Table 9?`,
      steps: [
        {
          ask: 'What is the full output range of regulator P?',
          md: `3% of 3.3 V is 0.099 V. So P's output lies between 3.3 × 0.97 = **3.201 V** and 3.3 × 1.03 = **3.399 V**.`,
        },
        {
          ask: 'Does that range fit inside Table 6?',
          md: `Yes. 3.201 V is above the 3.0 V minimum and 3.399 V is below the 3.6 V maximum, at every guaranteed extreme of the regulator.`,
        },
        {
          ask: 'Now regulator Q. What is its range, and where does it land?',
          md: `3.3 × 0.90 = **2.97 V** and 3.3 × 1.10 = **3.63 V**. Both ends fall outside 3.0 V to 3.6 V. The high end is still below the 3.9 V absolute maximum, so the part probably survives, but some regulators will hold it where nothing in its datasheet is promised. Q is rejected, whatever its *typical* output is.`,
        },
        {
          ask: 'With regulator P, does the supply tolerance change anything else you calculated?',
          md: `It can. VIH and VIL are written as fractions of VDD, so if they scale with the supply, at the high end VIH = 0.75 × 3.399 ≈ **2.55 V** and at the low end 0.75 × 3.201 ≈ **2.40 V**. But Table 9's header fixes VDD = 3.3 V, so the table only promises those fractions there. Look in the real datasheet for a statement that covers the whole supply range. Until you find one, make sure any signal you feed in clears the higher figure, 2.55 V, with room to spare.`,
        },
      ],
      takeaway: `Regulator P is the safe choice. Convert every "±" into a minimum and a maximum, check both ends against the recommended range (not the absolute maximum), and then recheck any threshold that depends on the supply at its worst-case end, under the conditions its table actually states.`,
    },

    `## Finding these numbers in a real datasheet

A real microcontroller datasheet runs to dozens of pages. You don't read it front to back. You go to it with a question. Here's a routine that works on almost every part:

1. **Check you have the right document.** The title page names the exact part number and a revision or date. A *datasheet* gives limits and pinout, while a *reference manual* (or "technical reference manual") explains registers and peripherals. The electrical limits are in the datasheet.
2. **Use the table of contents or the PDF search** instead of scrolling. Search for \`Absolute Maximum\`, then \`Recommended Operating\`, then \`DC Characteristics\` (some vendors say "Electrical Characteristics" or "Static characteristics").
3. **Read a table row from left to right:** symbol, parameter, **conditions**, Min, Typ, Max, unit. The conditions column is part of the number. "VOH min = VDD − 0.4 V" means nothing until you add "at IOH = 8 mA".
4. **Read the table's header line and every footnote.** The header often fixes the supply voltage and temperature at which the whole table applies. The footnotes carry the exceptions: pins with a lower limit, a total that applies per group of pins, values "guaranteed by design, not tested".
5. **Check the unit and its prefix** before you copy a number. mA against µA, or V against mV, is a factor of a thousand.
6. **Write down where you found it:** document name, revision, table or section number. Next month you, or a reviewer, will want to check it.

What if you can't find a limit you need? Then that absence is information in itself: you may not assume a value. Design with a wide margin and say so in your notes.

### See a pin limit at work

The tool below is a model of the worked example: an LED and a series resistor on an output pin. Set **Pin current limit** to the 8 mA of the fictional Table 9, then move the resistor and watch the current readout against that limit.

Find the smallest standard resistor that keeps the pin inside the limit. Then tick **Leave the resistor out** to see what a tutorial circuit that "works" can hide.

The resistor arithmetic behind the readout is the subject of the Electronics section. For now, concentrate on which number you're comparing with which limit.`,

    {
      t: 'widget',
      name: 'led-resistor',
      props: { vsupply: 3.3, vf: 2.0 },
      caption:
        "This is a model and not a measurement: the LED is treated as a fixed voltage drop and the pin as an ideal source. The 8 mA figure belongs to this lesson's fictional part. It isn't any real chip's limit.",
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Leave the resistor out only in the model',
      md: `Ticking **Leave the resistor out** costs nothing here. On a real board, the same experiment can push a pin past its absolute maximum current in the first second, and the damage may not show until later.

When you build the LED circuit for real, work it out first, put the resistor in before you apply power, and start with a larger value than you calculated. Then measure the voltage across the resistor, work out the current, and only step down to a smaller resistor if the reading says the pin is still inside its limit.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `Table 9's header reads "VDD = 3.3 V, TA = 25 C". Your product will run at VDD = 3.0 V inside a warm enclosure at 70 C. What does Table 9 promise about VOH in your product?`,
          kind: 'concept',
          choices: [
            {
              t: 'The same VDD − 0.4 V at 8 mA, because 3.0 V and 70 C are both inside Table 6.',
              why: `Being inside Table 6 means the part is in its operating range. It doesn't move Table 9's own stated conditions, and the header limits what that table guarantees.`,
            },
            {
              t: 'Nothing directly; its stated conditions differ from yours.',
              ok: true,
              why: `The header is part of every number in the table. You need data at your conditions (another table, a footnote or a graph) or a design with enough margin to cover the gap.`,
            },
            {
              t: 'A better VOH than at 25 C, because a lower supply makes the output transistor draw less current.',
              why: `The table doesn't say how VOH changes with supply or temperature, so this is a guess about behaviour the datasheet hasn't promised.`,
            },
          ],
        },
      ],
    },

    `## Now try it on a real datasheet

Do this now with the microcontroller you'll use first. For an ESP32 board, find the *ESP32 Series Datasheet* on
Espressif's documentation site (the References page links to it). Don't search for a blog post that quotes the
numbers. Open the PDF itself and find:

1. The absolute maximum ratings table. Record its section number and the supply-voltage limits.
2. The recommended operating conditions table. Record the supply range.
3. The DC characteristics table. Record the conditions under which the output high and low voltages are specified,
   and any per-pin or cumulative current figures and their footnotes.

Write the section numbers and values in a notebook entry titled "ESP32 electrical limits".

This course doesn't quote those numbers for you, on purpose. Finding them is the skill you're practising, and a
number copied from a course is one more thing that could be out of date.`,

    {
      t: 'refs',
      items: [
        {
          title: 'Espressif: ESP32 Series Datasheet',
          url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf',
          note: 'The URL loads (it redirects to documentation.espressif.com). In version 5.3, the tables this exercise asks for are in section 5 (Tables 5-1 to 5-3). Check the version on the title page of the copy you open.',
        },
      ],
    },
  ],
  quiz: [
    {
      kind: 'concept',
      q: `You answer a quiz question wrongly, read the explanation, and answer it correctly on the second try. How does this count toward mastering the lesson?`,
      choices: [
        {
          t: `It counts as correct for this attempt, because what matters is that you reached the right answer in the end.`,
          why: `Once you've read the feedback, you're recognising the answer instead of producing it. The score is meant to measure what you knew before the explanation.`,
        },
        {
          t: `It does not count for this attempt; only first-try answers are scored, and you can retake the assessment later.`,
          ok: true,
          why: `Your score is the fraction you got right first time. Reviewing and then retaking the assessment is the route the course intends.`,
        },
        {
          t: `It counts as half a mark, because the second try shows partial understanding of the idea.`,
          why: `There's no partial credit. An answer you choose after reading the feedback shows recognition, and the score is meant to record what you could produce before it.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `You finish a lab using only the simulator and record it as "completed without hardware". What does the skills matrix show for the skills in that lab?`,
      choices: [
        {
          t: '"Built in a lab", one level below "Verified on hardware".',
          ok: true,
          why: `The matrix keeps evidence from a model separate from evidence from a physical board.`,
        },
        {
          t: '"Verified on hardware", because the simulation produced the correct output.',
          why: `When a model agrees with your reasoning, that says nothing about your wiring, supply or parts. That's why the matrix keeps the two apart.`,
        },
        {
          t: 'Nothing; labs done in simulation are not recorded.',
          why: `Simulation is real evidence of your reasoning, and the app does record it. It's labelled for what it is.`,
        },
      ],
    },
    {
      kind: 'circuit',
      q: `A part's absolute maximum supply voltage is 3.9 V and its recommended maximum is 3.6 V. Your regulator's output can be anywhere from 3.5 V to 3.8 V depending on load. Is this acceptable?`,
      choices: [
        {
          t: 'Yes: 3.8 V is below 3.9 V, so the part is never damaged and therefore works.',
          why: `"Not damaged" and "works as specified" are two different promises. Between the two limits, the manufacturer guarantees neither behaviour nor lifetime.`,
        },
        {
          t: `No: above 3.6 V the part's specifications are no longer guaranteed.`,
          ok: true,
          why: `You design inside the recommended operating conditions. The absolute maximum is a stress limit, so it's never something to aim for.`,
        },
        {
          t: 'Yes, as long as the typical output of the regulator is 3.6 V or less.',
          why: `Your design has to hold at the extremes the regulator is allowed to reach, and the typical value tells you nothing about those.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `Which notebook entry will be most useful when the same fault returns in a month?`,
      choices: [
        {
          t: `"Fixed the serial problem after about two hours. Tried lots of things: cables, drivers, a reboot, a reflash. Works now, so do not touch the setup. Remember this for next time."`,
          why: `This lists activity, and none of it is evidence. There's no symptom, no single change tied to a result, and you can't repeat "lots of things" next month.`,
        },
        {
          t: `"No output on /dev/ttyUSB0 at 115200; expected boot log. Swapped the USB cable only: port now in dmesg, log visible. Old cable has no data lines; labelled it."`,
          ok: true,
          why: `This one has everything you'd need: the symptom, the expectation, the single change, the observation and the conclusion.`,
        },
        {
          t: `A sharp, well-lit photo of the working board and its wiring from above, with the date and time in the file name and no accompanying text.`,
          why: `A photo helps you with the wiring, but it can't tell you what was wrong before or which change mattered.`,
        },
      ],
    },
    {
      kind: 'circuit',
      q: `A datasheet specifies VOL ≤ 0.4 V "at IOL = 4 mA". You sink 15 mA through that pin, which is below the absolute maximum pin current. What can you say about the pin's low-level voltage?`,
      choices: [
        {
          t: `It is still at most 0.4 V, because 15 mA is within the pin's absolute maximum rating and the limit holds up to there.`,
          why: `The 0.4 V figure is tied to its test condition. At nearly four times that current, the output transistor drops more voltage.`,
        },
        {
          t: `It is not specified: higher than at 4 mA, by an amount the datasheet does not promise.`,
          ok: true,
          why: `A guarantee only applies under its stated condition. Outside that condition you're relying on behaviour nobody has specified.`,
        },
        {
          t: `It is 1.5 V, because VOL scales in proportion to the current: 0.4 V × 15 / 4.`,
          why: `Scaling linearly assumes the output has a fixed resistance. The datasheet only gives you a limit at one condition. It doesn't give you a resistance you can extrapolate from with any confidence.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `Before powering a new circuit you write "expect about 1.65 V at the divider midpoint". The meter reads 3.3 V. What is the value of having written the prediction?`,
      choices: [
        {
          t: `None: the measurement is what matters, and a reading of 3.3 V is the same fact whether or not you guessed first.`,
          why: `Without an expectation, 3.3 V would look like a perfectly ordinary number and you'd move on.`,
        },
        {
          t: `It turns the reading into evidence: something in the lower half of the divider is not connected the way you think.`,
          ok: true,
          why: `The mismatch points you at where the fault is before you've touched anything.`,
        },
        {
          t: `It shows the meter is faulty, since a correctly built divider cannot read the full supply voltage.`,
          why: `That's one hypothesis. But the reading equals the supply voltage, which is exactly what an open lower resistor would give you. Test the simplest explanation first.`,
        },
      ],
    },
  ],
};

const bench: Lesson = {
  id: 'fnd-bench',
  title: 'Your hardware bench in three tiers',
  minutes: 45,
  summary:
    'What to buy first, what to add later, what each instrument is for, which boards are for learning and which are competition hardware, and how to keep yourself and your parts safe.',
  skills: ['fnd-bench-plan', 'fnd-safety'],
  blocks: [
    `## What bench equipment is for

In the last lesson you saw that a prediction only pays off when you can check it. Bench instruments are how you
check. Each one lets you test a different class of hypothesis directly, so when you buy equipment you're
deciding which questions you want to be able to answer.

Take a common situation. You've flashed a board that should print a line every second, and the terminal stays
empty. The fault could be in the code, the baud rate, the USB cable, the wrong serial port, a wire in the wrong
breadboard row, or the supply. That's six hypotheses.

With only a board and a laptop, the one test you have is to change the code and try again. That tests one of the
six, and slowly.

This lesson sorts the equipment into three tiers by *the questions it answers*. That way you buy the next tool when
you meet the question it answers, and not before.`,

    `## Tier 1: beginner

This tier is enough to build and debug every circuit in the Electronics and ESP32 sections.

| Item | What it is for | What to look for |
|---|---|---|
| ESP32 development board | The computer you program. A dev board adds a regulator, a USB connection and buttons around the bare module | A board with pin headers that fit a breadboard, a USB connector, and clearly labelled **EN** (reset) and **BOOT** buttons. Note which chip it carries: ESP32, ESP32-S3, ESP32-C3 and ESP32-C6 differ in CPU architecture and pins |
| Solderless breadboard | Build circuits without soldering | Full-size (about 830 tie points) with power rails. On many boards the rails are split in the middle: check with the meter |
| Jumper wires | Connections | Male-to-male for the breadboard, some male-to-female for modules. Pre-formed solid-core wire keeps a board tidy |
| Resistor assortment | Limit current, set voltages, pull lines up or down | A kit covering 100 Ω to 1 MΩ. Quarter-watt through-hole |
| LEDs and push buttons | The simplest output and input | Standard 5 mm or 3 mm LEDs in a few colours; 6 mm tactile switches |
| Digital multimeter | Measure voltage, resistance, continuity, current | **Continuity mode with a beeper** is the feature you will use most. Auto-ranging saves mistakes. Fused current inputs. Brand is unimportant at these voltages |
| USB **data** cable | Power, flashing and serial console | Must carry data. See the warning below |`,

    {
      t: 'callout',
      kind: 'warn',
      title: 'Charge-only USB cables',
      md: `Many of the cables shipped with power banks, lamps and headphones have only the two power wires inside. The board's power LED lights, so everything looks fine. But the computer never sees a device: nothing appears in \`lsusb\`, there's no \`/dev/ttyUSB0\`, and flashing fails with "port not found".

This is one of the most common first-day faults. Test each new cable once with a device you know enumerates, then label it.`,
    },

    `### A first taste: reading a resistor

Resistor kits arrive in paper strips, and loose resistors end up mixed together on the desk. To tell them apart you
read the value, which is printed on the body as coloured bands.

Try a few in the tool below, then check a real resistor from your kit against your multimeter. Trust the meter over
your eyes: band colours are easy to misread under warm light (red, orange and brown especially).`,

    {
      t: 'widget',
      name: 'resistor-code',
      props: { mode: 'explore' },
      caption:
        "Set the bands to match a resistor from your kit and compare the value with your meter reading. Expect the reading to fall within the tolerance band. It won't be exactly equal.",
    },

    {
      t: 'check',
      questions: [
        {
          q: `Under your desk lamp you read a resistor's bands as yellow, violet, brown: 47 × 10 = 470 Ω. With the resistor out of circuit, your meter reads 4.68 kΩ. What do you conclude?`,
          kind: 'circuit',
          choices: [
            {
              t: 'The resistor has drifted out of tolerance and belongs in the bin.',
              why: `A drift by a factor of ten isn't tolerance or ageing. A factor of exactly ten points at the multiplier band, which is where a colour misreading changes the value tenfold.`,
            },
            {
              t: 'The meter is on the wrong range, so the reading is ten times too high.',
              why: `A meter's range changes the resolution and where the decimal point sits on the display. It doesn't multiply a correct reading by ten, and an auto-ranging meter picks the range itself.`,
            },
            {
              t: 'The third band is red, not brown: it is 4.7 kΩ.',
              ok: true,
              why: `Yellow, violet, red is 47 × 100 = 4700 Ω, and 4.68 kΩ is well inside a normal tolerance of that. Brown and red are among the colours that are easy to confuse under warm light, so the meter settles it.`,
            },
          ],
        },
      ],
    },

    `## Tier 2: intermediate

Add these when you start the Protocols, RTOS and Debugging sections. Each one answers a question the multimeter
can't.

| Item | Question it answers | What to look for |
|---|---|---|
| Logic analyser | "What bits actually went over this wire, and when?" Records several digital signals and decodes UART, I2C, SPI | **Sample rate** at least four times the fastest signal's bit rate, more for comfort. Eight channels is plenty. Supported by sigrok/PulseView. Input voltage range that includes 3.3 V and 5 V logic |
| USB-to-UART adapter | "What is this other device saying on its serial pins?" A second, independent serial port | **3.3 V logic levels**, or a jumper to select them. A 5 V-only adapter can overstress a 3.3 V pin. Exposes TX, RX and GND; some also expose DTR/RTS |
| I2C and SPI sensor modules | Real peripherals to talk to | Breakout boards that state their supply voltage and logic level. Download the sensor's datasheet before buying |
| Small OLED display | Output that does not depend on the serial port | Check which controller and which bus (I2C or SPI) the module uses, and its I2C address if applicable |
| Hobby servo or small DC motor | Loads that draw real current and inject electrical noise | A motor needs a driver (transistor or driver IC) and usually its own supply |
| External power supply | "Is my problem the supply?" Power that does not come from a USB port | A bench supply with an adjustable **current limit** is the most useful kind: set the limit low and a wiring mistake becomes a reading instead of smoke. A regulated plug-in supply of the right voltage is the minimum |
| Additional ESP32 boards | Two-device experiments: one sends, one receives; one attacks, one defends | Any second board. A different chip variant (for example one Xtensa, one RISC-V) lets you compare |`,

    `The bench supply's current limit is worth a picture, because it changes what a wiring mistake does. Below its limit the supply holds the voltage you set. At the limit it holds the current instead, and lets the voltage fall.`,

    {
      t: 'figure',
      caption:
        'Output voltage against load current for a bench supply with a current limit. Illustrative shape only, with no real values: a normal load sits on the flat part; a short is held at the limit with the voltage collapsed.',
      svg: `<svg viewBox="0 0 640 240" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<g stroke="currentColor" stroke-width="1.5" fill="none">
<path d="M130 190V36"/><path d="M125 44l5-10 5 10"/>
<path d="M130 190h470"/><path d="M592 185l10 5-10 5"/>
</g>
<path d="M130 70h290V190" stroke="var(--sig1)" stroke-width="3" fill="none"/>
<path d="M420 70v-8M420 190v8" stroke="var(--line)" stroke-width="1.5" fill="none"/>
<circle cx="250" cy="70" r="7" fill="var(--ok)"/>
<circle cx="420" cy="178" r="7" fill="var(--bad)"/>
<text x="138" y="26">Output voltage</text>
<text x="120" y="75" text-anchor="end">set voltage</text>
<text x="250" y="100" text-anchor="middle">normal load: voltage held</text>
<g font-size="13">
<text x="432" y="130">short or wrong wiring:</text>
<text x="432" y="148">current held at the limit,</text>
<text x="432" y="166">voltage falls</text>
</g>
<text x="420" y="216" text-anchor="middle">current limit</text>
<text x="600" y="232" text-anchor="end">Load current</text>
</svg>`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Powering a new circuit from a bench supply for the first time',
      md: `A current limit only protects you if it's set before the circuit is connected. With the output switched off and nothing attached, set the voltage and check it on the supply's display or with your meter. Then set the limit a little above the current you expect the circuit to draw, not at the supply's maximum.

Connect the circuit, switch the output on, and watch the current reading for the first few seconds. If the supply goes into current limit, switch off and look for the fault. Turning the limit up to "give it more" removes the only thing standing between a wiring mistake and a hot part.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `You set a bench supply to 3.3 V with a 100 mA limit for a breadboard circuit you expect to draw about 30 mA. At switch-on the display shows 100 mA and 0.6 V. What should you do?`,
          kind: 'circuit',
          choices: [
            {
              t: 'Raise the limit to 500 mA so the circuit can draw what it needs to start up.',
              why: `Your circuit should need about 30 mA, so a demand that pins the supply at its limit is the symptom of a fault. Raising the limit lets that fault draw five times more current and heat whatever is wrong.`,
            },
            {
              t: 'Switch off and look for a short or a reversed part.',
              ok: true,
              why: `The supply is in current limit with the voltage collapsed, which is the short-circuit corner of its curve. The limit has turned a wiring fault into a reading, so find it before applying power again.`,
            },
            {
              t: 'Leave it on for a minute so the capacitors charge and the voltage recovers.',
              why: `Capacitors charge in a tiny fraction of a second at these currents. A voltage still held down after the first moment means current is going somewhere it shouldn't, and every second adds heat.`,
            },
          ],
        },
      ],
    },

    `## Tier 3: advanced

These are for the Debugging, Security and eCTF sections.

| Item | Question it answers | What to look for |
|---|---|---|
| Oscilloscope | "What is the *voltage* doing over time?" Shows edges, ringing, noise, supply dips, analogue levels | **Bandwidth** several times the highest frequency you care about, and a sample rate several times the bandwidth. Two channels minimum. Know the probe's ×1/×10 setting |
| JTAG/SWD debug probe | "Where is the CPU, and what is in memory right now?" Halt, step, inspect, flash | Supported by OpenOCD for your target. Check the voltage levels it supports. Many dev boards include a probe on board, in which case you do not need a separate one |
| An ARM Cortex-M development board | Most of the embedded industry and recent eCTF targets use Cortex-M. Learn its debug and interrupt model on a general-purpose board | A vendor evaluation board with an **on-board debugger** and good documentation |
| MAX78000FTHR | Competition hardware; see below | |
| TI MSPM0L2228 development hardware (MSP-LITO-L2228 or LP-MSPM0L2228 LaunchPad) | Competition hardware; see below | |`,

    `## General-purpose learning hardware and official competition hardware are different things

The last two rows of that table are a different kind of item from everything above them, so keep the two
categories apart when you plan what to buy.

**General-purpose learning hardware** is anything you choose because it's cheap, well documented and widely used.
That's why the ESP32 family is this course's main teaching platform. Nothing about it is tied to a competition.

**Official competition hardware** is whatever the MITRE eCTF organisers specify for a given year. It changes from
year to year, and teams normally receive the boards or are told exactly what to obtain. Here's what the public
reference designs show:

| Competition year | Microcontroller | Board | Source |
|---|---|---|---|
| eCTF 2024 | Analog Devices MAX78000 (Arm Cortex-M4 with FPU, plus a RISC-V core) | MAX78000FTHR: the reference design builds for the \`FTHR_RevA\` board support package | [2024 reference design](https://github.com/mitre-cyber-academy/2024-ectf-insecure-example) |
| eCTF 2025 | MAX78000 | MAX78000FTHR, same board support package | [2025 reference design](https://github.com/mitre-cyber-academy/2025-ectf-insecure-example) |
| eCTF 2026 | Texas Instruments MSPM0L2228 (Arm Cortex-M0+) | **MSP-LITO-L2228**, a custom board that TI designed and donated for the competition. It is **not sold commercially**. The 2026 rules describe TI's LP-MSPM0L2228 LaunchPad, which you can buy, as "largely interchangeable". The MSP-LITO board has no debug probe on it: you connect an external TI XDS110 with eight jumper wires. The LaunchPad has an XDS110 on board | [2026 rules: MSPM0L2228 board page](https://rules.ectf.mitre.org/2026/getting_started/mspm0l2228.html), [2026 reference design](https://github.com/ectfmitre/2026-ectf-insecure-example) |

Earlier years used entirely different hardware (AVR, PSoC, Zynq FPGA boards, TI Tiva C), and some years were
emulated only. The eCTF section covers that history.`,

    {
      t: 'callout',
      kind: 'decision',
      title: 'Do not buy competition boards to start learning',
      md: `**Choice:** learn on an ESP32 and a general Cortex-M board first. Buy competition hardware only once you've read that year's official rules.

**Why:** the competition target changes between years, and the organisers may supply boards or require a specific revision. The skills that transfer (reading a datasheet, a debugger, a bus capture, a threat model) aren't specific to one chip.

A MAX78000FTHR bought today is useful for studying the 2024 and 2025 designs. It won't help you with a future season on different silicon.

The 2026 board (MSP-LITO-L2228) can't be bought at all. The board you can buy for studying the 2026 design is TI's LP-MSPM0L2228 LaunchPad, which the 2026 rules call "largely interchangeable" and for which MITRE publishes a separate bootloader image.

**When the other choice is right:** if you're on a team for a specific year, or you want to reproduce a past year's reference design exactly, get that year's board. Check the rules site for that year before you pay.`,
    },

    `## Electrical safety for low-voltage work

Everything in this course runs from USB (5 V) or a low-voltage supply, with logic at 3.3 V. At those voltages the
risk is to the *parts*, to your laptop's USB port, and occasionally to your fingers from something hot. Follow these
rules from the first day.

- **Never work on mains.** No project in this course connects to a wall socket except through a sealed, certified
  power adapter or your computer. Do not open power adapters. Do not build mains circuits on a breadboard. Mains
  voltage can kill, and a breadboard has no isolation at all.
- **Power off before you rewire.** Unplug USB, move the wires, look at the result, then plug in again. Most dead
  pins are killed by a wire brushing a neighbouring row while the board is live.
- **Avoid shorts.** A **short** is a direct connection from a supply rail to ground, and it carries as much current
  as the supply can give. A USB port will usually shut down to protect itself. A battery won't. Keep the desk clear
  of loose wire offcuts, screws and tools, and never rest a powered board on anything metal.
- **Check the supply rails before connecting a new part.** Measure that the rail really is 3.3 V and not 5 V. Many
  dev boards have both pins right next to each other.
- **Mind polarity.** Electrolytic capacitors, LEDs, diodes and most ICs have a correct orientation. A reversed
  electrolytic capacitor can vent or burst.
- **Motors and servos get their own supply**, with its ground joined to the board's ground. If they share a USB
  port's supply with a microcontroller, their current and noise will reset it.
- **Lithium cells deserve respect.** Never short them, puncture them or charge them with an improvised circuit.
  This course doesn't require them.
- **Something hot or a smell means power off first**, then investigate. If a regulator or chip is too hot to touch,
  something wrong is connected to it.

### Static electricity

Your body can carry thousands of volts of static charge without you noticing, and a chip input can be damaged by
far less than you can feel. That sudden transfer of charge is called electrostatic discharge ([[ESD]]). The damage
it does is often partial: the part still works, but it has been weakened.

For dev-board work, sensible habits are enough:

- Touch a grounded metal object before you handle boards (the unpainted case of a plugged-in desktop PC, or a
  grounded bench supply).
- Hold boards by their edges.
- Keep boards in their antistatic bags when you store them.
- Avoid working on carpet in synthetic clothing in dry weather.`,

    {
      t: 'check',
      questions: [
        {
          q: `Your dev board has its 5V and 3V3 header pins side by side. You're about to power a new 3.3 V sensor module from the board. Which step comes first?`,
          kind: 'circuit',
          choices: [
            {
              t: 'Connect the module and check that its power LED lights before you add the signal wires.',
              why: `A lit LED tells you the module has some supply, and it would light on 5 V too. By the time you see it, a 3.3 V part on the wrong pin has already been stressed.`,
            },
            {
              t: 'Measure the pin you plan to use against GND, with nothing connected.',
              ok: true,
              why: `With nothing attached, a wrong rail costs you nothing but a reading. Confirming 3.3 V before the module is in place is the check the safety rules ask for.`,
            },
            {
              t: 'Connect the module and touch its chip after a few seconds to make sure it is not overheating.',
              why: `Heat is a sign that damage is already under way. Waiting for it means using the part as the test instrument.`,
            },
          ],
        },
      ],
    },

    {
      t: 'predict',
      q: `You plug a new ESP32 board into your Ubuntu machine with a cable that came with a power bank. The board's red power LED lights. You run \`lsusb\` before and after plugging in. What do you expect to see, and what does each outcome tell you?`,
      reveal: `If the cable is charge-only, \`lsusb\` shows **exactly the same list** before and after. The power LED only proves that the two power wires are intact.

With no new USB device, you know the fault is somewhere *before* the operating system's drivers: the cable, the connector, or the board's USB bridge chip. It can't be a permissions problem or a wrong baud rate, because those only matter once a device exists.

If a new line does appear (for example a "CP210x UART Bridge" or "CH340 serial converter" entry), the cable carries data. The next thing to check is the device node, which is the subject of the next lesson.

You'll use this pattern for the whole course: choose the observation that splits the possible causes in half.`,
    },

    {
      t: 'exercise',
      prompt: `You want to capture an SPI bus running at 8 MHz with a logic analyser. Using the rule of thumb from the table (sample at least four times the bit rate), what is the minimum sample rate in MS/s? Then decide whether a common low-cost analyser advertised at 24 MS/s is adequate for this bus.`,
      hints: [
        `Start with the units. One megasample per second (MS/s) is one million samples per second, and the bit rate here is 8 million bits per second.`,
        `You want four samples for every bit, so multiply the bit rate by four.`,
      ],
      answer: {
        type: 'number',
        value: 32,
        tol: 0.5,
        unit: 'MS/s',
        why: 'A 24 MS/s analyser gives only three samples per bit here, so it is not adequate for this bus.',
      },
      solution: `4 × 8 MHz = **32 MS/s** minimum.

So what does a 24 MS/s analyser give you? Three samples per clock period. It will show activity on the bus, but with so few samples per bit the measured edge positions are wrong by up to a third of a bit. The SPI decoder will sometimes sample data on the wrong side of a clock edge and report wrong bytes.

You have two options. You can slow the bus down while you debug (most SPI devices are happy at 1 MHz, where 24 MS/s gives 24 samples per bit), or you can use a faster analyser. Slowing the bus costs nothing, and it's what engineers usually do first.

The same 24 MS/s analyser is more than enough for UART at 115200 baud (about 208 samples per bit) and for I2C at 100 kHz or 400 kHz.

Remember too that a logic analyser only records whether each sample was above or below its threshold. If the *shape* of the edge is the problem, you need the oscilloscope.`,
    },

    {
      t: 'worked',
      title: 'Setting up one capture for three buses',
      problem: `One board runs three buses at once, all at 3.3 V logic: a UART console at 115200 baud, an I2C sensor at 400 kHz and an SPI display with a 2 MHz clock. You want all three on one capture from an eight-channel analyser that samples at up to 24 MS/s and accepts 3.3 V and 5 V logic. Choose a sample rate, and plan how to connect the analyser without risking the board.`,
      steps: [
        {
          ask: 'Which of the three signals sets the minimum sample rate?',
          md: `All channels share one sample rate, so the fastest signal decides it. The SPI clock at 2 MHz is the fastest. Four samples per bit gives 4 × 2 MHz = **8 MS/s** as the minimum.`,
        },
        {
          ask: 'How many samples per bit does 24 MS/s give each bus?',
          md: `SPI: 24 MS/s ÷ 2 MHz = **12** samples per bit. I2C: 24 MS/s ÷ 400 kHz = **60**. UART: 24 MS/s ÷ 115200 baud ≈ **208**. All three are well above four.`,
        },
        {
          ask: 'Why not always use the highest rate?',
          md: `Each second of capture at 24 MS/s is 24 million samples per channel, three times as many as at 8 MS/s. If the fault you want takes minutes to appear, a lower rate that still keeps a margin (here 12 or 16 MS/s if your analyser offers them, giving 6 or 8 samples per SPI bit) lets you record for longer. For short captures, 24 MS/s is the comfortable choice.`,
        },
        {
          ask: 'What do you check before clipping the probes on?',
          md: `Three things. The analyser's input range covers 3.3 V logic, which this one does. The board is unplugged while you attach the clips, so a clip that slips between two pins can't short them. And the analyser's ground lead goes to the board's ground before any signal lead, because without a common ground the analyser can't measure anything correctly.`,
        },
      ],
      takeaway: `Sample at 24 MS/s for short captures, or no lower than 8 MS/s for long ones. The rule carries over to any mixed capture: the fastest signal sets the rate for every channel, and the connection is made with the board off and the ground first.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Connecting an analyser or a USB-to-UART adapter to a board',
      md: `Both instruments connect your laptop's ground to the board's ground, and both put their own signal lines on the board's pins. So treat a new connection like a wiring change: power the board off, connect ground first, then the signals.

Check the logic level of the adapter or analyser before you connect it, as the Tier 2 table says: a 5 V-only adapter driving its TX line into a 3.3 V pin can overstress it. And connect an adapter's TX to the board's RX, never TX to TX, where two outputs would drive the same wire.`,
    },

    `## Putting it to work: plan a purchase

You've finished the beginner tier. Your next project has an ESP32 reading a temperature sensor over I2C and
sending the reading to a second ESP32 over UART. The second board sometimes shows a wrong value.

Write a notebook entry that answers these:

1. List three different hypotheses for the wrong value (one on the I2C side, one on the UART side, one about power).
2. For each, name the instrument from the tables that would confirm or eliminate it, and the one specification of
   that instrument that matters for this measurement.
3. Which single purchase eliminates the most hypotheses? Justify it.

There's no single correct answer. A good answer names the observation each tool would give you as well as the
tool.`,
  ],
  quiz: [
    {
      kind: 'circuit',
      q: `A board's power LED is on, but the computer shows no new USB device at all. Which cause fits this observation best?`,
      choices: [
        {
          t: `Your user is not in the dialout group, so the system hides the device.`,
          why: `Group membership controls who may open a device node. Here no device has been detected at all, so there's nothing for you to be denied access to.`,
        },
        {
          t: 'The cable has power wires but no data wires.',
          ok: true,
          why: `Power is present but nothing enumerates. That combination is the signature of a charge-only cable (or a damaged data line).`,
        },
        {
          t: 'The baud rate in the terminal is wrong.',
          why: `Baud rate affects the bytes on a port that's already open. Here the computer hasn't even created a port.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `You are buying a USB-to-UART adapter to listen to the serial pins of a 3.3 V microcontroller. Which property matters most?`,
      choices: [
        {
          t: `It supports baud rates well above the 115200 that most consoles use.`,
          why: `Nearly every adapter is faster than the rates used for consoles, so speed is rarely what's missing. And speed won't protect the pin you connect it to.`,
        },
        {
          t: `Its logic level is 3.3 V, or can be switched to 3.3 V with a jumper.`,
          ok: true,
          why: `An adapter that drives 5 V onto its TX line can exceed the absolute maximum input voltage of a 3.3 V pin, which is the stress limit from the first lesson.`,
        },
        {
          t: `It exposes the DTR and RTS lines as well as TX, RX and ground.`,
          why: `Those lines help with automatic reset on some boards. They do nothing to make the adapter electrically compatible with the pin you connect it to.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `A teammate says: "eCTF uses the MAX78000FTHR, so let's all buy one to prepare for next season." What is the accurate response?`,
      choices: [
        {
          t: `Reasonable: eCTF has used the MAX78000FTHR for two seasons running, so the organisers have clearly standardised on it.`,
          why: `Two seasons in a row doesn't make a standard. The public reference designs show the target changing across years, including a change of vendor and CPU core between 2025 and 2026.`,
        },
        {
          t: `That board was the 2024 and 2025 target; 2026 uses a TI MSPM0L2228. Check the rules for your season first.`,
          ok: true,
          why: `Competition hardware is specified per year, and the official rules for that year are the authority on what it is.`,
        },
        {
          t: `Unnecessary: eCTF is run entirely in emulation, so teams never need to buy or handle physical boards.`,
          why: `Some past years were emulated only, but recent years use physical microcontroller boards.`,
        },
      ],
    },
    {
      kind: 'circuit',
      q: `Why does a bench supply with an adjustable current limit protect a first prototype better than powering it straight from a battery pack?`,
      choices: [
        {
          t: `It regulates the voltage more accurately than a battery, so the parts are never stressed by a rail that is slightly too high.`,
          why: `An accurate voltage is helpful, but it does nothing to limit the damage when you make a wiring mistake.`,
        },
        {
          t: `A wiring mistake draws only the small current you allowed, and shows up as a reading.`,
          ok: true,
          why: `When you limit the fault current you limit the heating, and heating is what destroys parts and tracks.`,
        },
        {
          t: `It isolates the circuit from mains earth, so static discharge from your hands cannot reach the parts through the supply.`,
          why: `A supply's current limit acts on the current drawn from its output. It does nothing about static discharge from your hand.`,
        },
      ],
    },
    {
      kind: 'circuit',
      q: `You need to move a jumper on a powered breadboard to a neighbouring row. What is the right procedure, and why?`,
      choices: [
        {
          t: `Move it quickly and carefully; contact lasting a few milliseconds is too brief to damage anything.`,
          why: `A wire that touches the wrong row for a few milliseconds can still put a supply rail on a pin or short two outputs together. Damage doesn't need long.`,
        },
        {
          t: 'Disconnect power, move the wire, check the wiring, reconnect.',
          ok: true,
          why: `With no power there's no fault current, whatever the wire touches on its way.`,
        },
        {
          t: `Hold the reset button while moving it, so that no pin is being driven during the move.`,
          why: `Reset stops the program, but the supply rails and the pin protection structures are still live.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `An I2C bus shows correct bytes on the logic analyser, yet the device sometimes misses its address. A colleague suspects slow, rounded rising edges. Which instrument tests that hypothesis?`,
      choices: [
        {
          t: `The logic analyser at its highest sample rate, so that each edge is covered by many samples.`,
          why: `At each sample it only reports whether the signal is above or below a threshold. A slow edge and a fast edge look the same once they've crossed it, however many samples you take.`,
        },
        {
          t: `An oscilloscope, which records the voltage of each edge against time.`,
          ok: true,
          why: `The shape of an edge is an analogue property. Only an instrument that records voltage can show it to you.`,
        },
        {
          t: `A multimeter on DC volts, held on the line while the bus is active.`,
          why: `A multimeter averages over a time far longer than one bus edge, so it can't show you an event that lasts microseconds.`,
        },
      ],
    },
  ],
};

const linux: Lesson = {
  id: 'fnd-linux',
  title: 'Linux command line and Ubuntu setup for embedded work',
  minutes: 50,
  summary:
    "The shell commands you'll use most, how a USB board becomes /dev/ttyUSB0, why you need the dialout group, and which services take over a serial port without telling you.",
  skills: ['fnd-linux-serial'],
  blocks: [
    `## Why serial ports fail on Linux, and where the causes are recorded

When you flash a board or watch its output, your tools talk to it through a serial device file such as
\`/dev/ttyUSB0\`. On a new Ubuntu installation that file goes wrong in three common ways: the port exists but can't
be opened, the port never appears, or the port appears for about two seconds and vanishes.

Here's what the first one looks like when you run the flash command:

\`\`\`text
Could not open /dev/ttyUSB0, the port is busy or doesn't exist.
([Errno 13] could not open port /dev/ttyUSB0: [Errno 13] Permission denied: '/dev/ttyUSB0')
\`\`\`

Each of the three symptoms has a specific cause, and Linux records that cause in a place you can read.

The tempting fix is to put \`sudo\` in front of everything. Resist it: \`sudo\` creates root-owned files in your
project, breaks the next build, and hides the cause.

In this lesson we'll go through the shell commands you need, how a USB board becomes a device file, and where to
look when that chain breaks.`,

    `## Shell essentials

You don't need to be a Linux administrator. You need about twenty commands. If you already use a terminal every
day, skim the table and move on.

| Task | Command | Note |
|---|---|---|
| Where am I, what is here | \`pwd\`, \`ls -l\`, \`ls -la\` | \`-a\` shows hidden files such as \`.gitignore\` |
| Move around | \`cd dir\`, \`cd ..\`, \`cd ~\`, \`cd -\` | \`cd -\` returns to the previous directory |
| Make, copy, move, delete | \`mkdir -p a/b\`, \`cp -r src dst\`, \`mv old new\`, \`rm file\`, \`rm -r dir\` | \`rm\` has no undo |
| Look at a file | \`less file\`, \`head -n 20 file\`, \`tail -f log\` | \`q\` quits \`less\`; \`tail -f\` follows a growing file |
| Search text | \`grep -rn "text" dir\` | \`-r\` recursive, \`-n\` line numbers |
| Find a file | \`find . -name "*.bin"\` | |
| Which program runs | \`which idf.py\`, \`command -v gcc\` | Tells you which copy is on your PATH |
| Environment variables | \`echo $PATH\`, \`export NAME=value\`, \`env\` | Set for the current shell only |
| Run a script *in* this shell | \`. ./export.sh\` (same as \`source ./export.sh\`) | Needed when the script must change your current shell's environment |
| Save output to a file | \`cmd > out.txt\`, \`cmd >> out.txt\` | \`>\` overwrites, \`>>\` appends |
| Become administrator for one command | \`sudo cmd\` | For installing packages and editing system files only |
| Install software | \`sudo apt update\`, \`sudo apt install pkg\` | |
| Who am I, which groups | \`whoami\`, \`id\`, \`groups\` | |
| Processes | \`ps aux\`, \`pgrep -a name\`, \`kill PID\` | |
| Manual | \`man cmd\`, \`cmd --help\` | |

Often you want to feed one command's output into another, for example to filter a long log. A **pipe**, written
\`|\`, does that: it connects the output of one command to the input of the next. You'll use these two forms
constantly:

\`\`\`bash
dmesg | grep -i tty            # keep only the lines that mention tty
idf.py build 2>&1 | tee build.log   # show the output and save it; 2>&1 includes error messages
\`\`\`

Two shell behaviours cause most of the confusion for beginners:

- **Environment changes are per shell.** When you set a variable or activate a tool environment, it affects that
  terminal window only. A new terminal starts clean. That's why a build that worked a minute ago can fail in a new
  tab with "command not found".
- **\`./script.sh\` and \`. ./script.sh\` are different.** The first starts a child shell, runs the script there,
  and throws the child's environment away when it finishes. The second runs the lines in your current shell, so the
  changes stay. Tool environment scripts such as ESP-IDF's \`export.sh\` must be run the second way.`,

    {
      t: 'check',
      questions: [
        {
          q: `You want to add one alias line to the end of your existing \`~/.bashrc\`, and you run the command below. What happens to the file?`,
          kind: 'code',
          code: `echo "alias ll='ls -l'" > ~/.bashrc`,
          lang: 'bash',
          choices: [
            {
              t: 'The alias line is added after the existing contents, ready for the next terminal.',
              why: `Adding to the end is what \`>>\` does. A single \`>\` opens the file for writing from the start, and the shell does that before \`echo\` even runs.`,
            },
            {
              t: 'Its old contents are gone; only the alias line is left.',
              ok: true,
              why: `\`>\` empties the file and writes the new output, and there is no undo. Use \`>>\`, and make a copy (\`cp ~/.bashrc ~/.bashrc.bak\`) before editing a file your shell depends on.`,
            },
            {
              t: 'The shell refuses, because a file that already exists cannot be the target of a redirection.',
              why: `Bash only refuses to overwrite when the \`noclobber\` option has been turned on, and it is off by default. Without it, the redirection goes ahead silently.`,
            },
          ],
        },
      ],
    },

    `## How a board becomes a file

Your computer speaks USB. The microcontroller's serial pins speak a simpler two-wire protocol called UART. On most
development boards the two aren't connected directly: a small **USB-to-UART bridge** chip sits between them and
translates.`,

    {
      t: 'figure',
      caption:
        'The path from your terminal program to the microcontroller. Each arrow is a place where the chain can break, and each one has its own check.',
      svg: `<svg viewBox="0 0 720 190" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="12" fill="currentColor">
<g fill="var(--surface)" stroke="var(--line)" stroke-width="1.5">
<rect x="8" y="40" width="120" height="60" rx="6"/><rect x="160" y="40" width="120" height="60" rx="6"/><rect x="312" y="40" width="110" height="60" rx="6"/><rect x="454" y="40" width="120" height="60" rx="6"/><rect x="606" y="40" width="106" height="60" rx="6"/>
</g>
<g text-anchor="middle">
<text x="68" y="66">Terminal or</text><text x="68" y="82">flashing tool</text>
<text x="220" y="60">Device node</text><text x="220" y="76" font-family="monospace">/dev/ttyUSB0</text><text x="220" y="92">(permissions)</text>
<text x="367" y="66">Kernel driver</text><text x="367" y="82">+ USB cable</text>
<text x="514" y="66">USB-to-UART</text><text x="514" y="82">bridge chip</text>
<text x="659" y="66">MCU UART</text><text x="659" y="82">TX / RX pins</text>
</g>
<g stroke="var(--sig1)" stroke-width="2" fill="none"><path d="M128 70h32M280 70h32M422 70h32M574 70h32"/></g>
<g fill="var(--sig1)"><path d="M160 70l-7-4v8zM312 70l-7-4v8zM454 70l-7-4v8zM606 70l-7-4v8z"/></g>
<g text-anchor="middle" fill="var(--muted)" font-size="11">
<text x="144" y="130">open()</text><text x="144" y="144">ls -l, id</text>
<text x="296" y="130">driver bound?</text><text x="296" y="144">dmesg</text>
<text x="438" y="130">enumerated?</text><text x="438" y="144">lsusb</text>
<text x="590" y="130">bytes on the wire?</text><text x="590" y="144">logic analyser</text>
</g>
<text x="8" y="176" fill="var(--muted)" font-size="11">On boards with native USB (for example the USB Serial/JTAG controller in ESP32-S3, C3 and C6) the bridge is inside the chip.</text>
</svg>`,
    },

    `When you plug the cable in, three things happen in order:

1. **Enumeration.** The USB host asks the new device what it is. The device answers with a vendor ID, a product ID
   and descriptors. \`lsusb\` lists every device that got this far.
2. **Driver binding.** The kernel matches those IDs, or the device class, to a driver. Common bridge chips (Silicon
   Labs CP210x, WCH CH340/CH341, FTDI) each have their own driver. Devices that implement the standard USB serial
   class (CDC-ACM) use the generic \`cdc_acm\` driver.
3. **Device node.** The driver registers a serial port, and a service called \`udev\` creates a file for it in
   \`/dev\`. That file is the **device node**, and it's what your programs open.

The name of that file tells you which kind of driver bound:

| Node | Driver type | Typical devices |
|---|---|---|
| \`/dev/ttyUSB0\` | Vendor-specific USB-serial bridge driver | Boards with a CP210x, CH340 or FTDI bridge chip: most classic ESP32 dev boards |
| \`/dev/ttyACM0\` | USB CDC-ACM class driver | Native-USB microcontrollers and on-board debug probes: the ESP32-S3/C3/C6 USB Serial/JTAG port, DAPLink-style probes |

The number at the end is assigned in order of arrival. If you unplug and replug while a program still has the old
node open, the board may come back as \`ttyUSB1\`.

### Watching it happen

You can watch those three steps as they happen. \`dmesg\` prints the kernel's log, and with \`-w\` it keeps running
and shows new lines as they arrive. Start it, then plug in the board.`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption:
        'Representative output for a board with a CP2102 bridge. Your timestamps, bus numbers and chip will be different. On some systems dmesg needs sudo.',
      code: `$ sudo dmesg -w
[ 1042.118] usb 1-2: new full-speed USB device number 7 using xhci_hcd
[ 1042.267] usb 1-2: New USB device found, idVendor=10c4, idProduct=ea60
[ 1042.267] usb 1-2: Product: CP2102 USB to UART Bridge Controller
[ 1042.301] cp210x 1-2:1.0: cp210x converter detected
[ 1042.303] usb 1-2: cp210x converter now attached to ttyUSB0
^C
$ lsusb
Bus 001 Device 007: ID 10c4:ea60 Silicon Labs CP210x UART Bridge
$ ls -l /dev/ttyUSB0
crw-rw---- 1 root dialout 188, 0 Nov 13 10:02 /dev/ttyUSB0`,
      explain: [
        {
          lines: '2',
          md: `The host controller saw a device connect. If you plug in and **no line appears at all**, the fault is electrical: the cable, the connector or the board.`,
        },
        {
          lines: '3-4',
          md: `Enumeration succeeded: the device reported its vendor ID (\`10c4\`) and product ID (\`ea60\`). Drivers and udev rules match on these two numbers.`,
        },
        {
          lines: '5-6',
          md: `The \`cp210x\` driver claimed the device and created \`ttyUSB0\`. This last line is the one that tells you which node to use.`,
        },
        {
          lines: '9',
          md: `\`lsusb\` shows the same IDs. It's handy for a quick before-and-after comparison.`,
        },
        {
          lines: '11',
          md: `The node is a character device (\`c\`), owned by user \`root\` and group \`dialout\`. The mode \`rw-rw----\` gives read and write access to the owner and to the group, and **nothing** to everyone else.`,
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: `You plug in a board. \`lsusb\` shows a new line with its vendor and product IDs, but \`dmesg\` shows no "attached to tty…" line, and there is no new \`/dev/ttyUSB*\` or \`/dev/ttyACM*\`. Which link in the chain has failed?`,
          kind: 'concept',
          choices: [
            {
              t: 'The cable: it carries power but has no data wires.',
              why: `A device without data wires never reports its IDs. Seeing them in \`lsusb\` means enumeration worked, so the cable is carrying data.`,
            },
            {
              t: 'Driver binding: no driver claimed the device.',
              ok: true,
              why: `Enumeration succeeded, and the step that creates a serial port is a driver binding to the device. With no driver, udev has no port to make a node for.`,
            },
            {
              t: 'Permissions: your user is not yet in the dialout group.',
              why: `Group membership decides who may open a node that exists. Here no node was created, so there is nothing to be refused access to.`,
            },
          ],
        },
      ],
    },

    `## Permissions: the dialout group

Line 11 above explains the "Permission denied" error from the start of this lesson. A device node is a file, and
Linux applies ordinary file permissions to it.

On Ubuntu, serial ports belong to the group \`dialout\` (the name is left over from dial-up modems). A normal user
isn't in that group, so you fall under "everyone else" and get no access.

The fix is to add your user to the group, once:`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      code: `sudo usermod -aG dialout "$USER"
# log out of the desktop session and back in (or reboot), then:
id -nG`,
      explain: [
        {
          lines: '1',
          md: `\`-G dialout\` names the group, and \`-a\` means *append*. Without \`-a\`, \`usermod -G\` **replaces** your supplementary groups with only this one. On a desktop system that removes you from \`sudo\`, among others. Always type \`-aG\`.`,
        },
        {
          lines: '2',
          md: `Linux reads your group membership when a login session starts. Terminals you already have open keep the old list.`,
        },
        {
          lines: '3',
          md: `This prints the groups of the *current* session, and \`dialout\` must appear here. If it appears in \`getent group dialout\` but not here, you haven't started a new session yet.`,
        },
      ],
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Fixing permissions with sudo or chmod 666',
      md: `\`sudo idf.py flash\` appears to work, but it runs the whole build as root. Files in your \`build\` directory become root-owned, and the next ordinary build fails with permission errors of its own.

\`sudo chmod 666 /dev/ttyUSB0\` works until you unplug the board, because the node is created fresh each time.

Both of these treat the symptom. Group membership fixes the cause, and you only do it once.`,
    },

    {
      t: 'predict',
      q: `You run \`sudo usermod -aG dialout "$USER"\`. It prints nothing, which means it succeeded. Without closing the terminal, you immediately run the flash command again. What happens?`,
      choices: [
        {
          t: 'It works: the group was added, and the kernel checks membership each time a file is opened.',
          why: `The group database was updated, but a session that's already running doesn't re-read it. Check what \`id -nG\` prints in that same terminal.`,
        },
        {
          t: 'Permission denied again, until you start a new login session.',
          ok: true,
          why: `A process inherits its group list from the session that started it, and that list was fixed when you logged in.`,
        },
        {
          t: 'It fails because usermod needs the board unplugged.',
          why: `\`usermod\` edits the account database. It has no connection to any device, plugged in or not.`,
        },
      ],
      reveal: `Every process carries a list of group IDs, copied from its parent. Your terminal got its list from the desktop session, and the desktop session got it at login. Editing \`/etc/group\` only changes what the *next* login will receive.

The reliable fix is to log out of the desktop and back in, and a reboot always works. For a quick test, \`newgrp dialout\` starts a sub-shell with the new group, but only that one shell is affected.`,
    },

    {
      t: 'figure',
      caption:
        'How Linux reads the permission string of the device node from the dmesg example. Which group of three letters applies to you depends on whether your session is in the group dialout.',
      svg: `<svg viewBox="0 0 640 220" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<text x="60" y="30" fill="var(--muted)" font-family="monospace">ls -l /dev/ttyUSB0</text>
<g fill="var(--surface)" stroke="var(--line)" stroke-width="1.5">
<rect x="60" y="44" width="50" height="44" rx="4"/>
<rect x="130" y="44" width="120" height="44" rx="4"/>
<rect x="270" y="44" width="120" height="44" rx="4" stroke="var(--ok)"/>
<rect x="410" y="44" width="120" height="44" rx="4" stroke="var(--bad)"/>
</g>
<g text-anchor="middle" font-family="monospace" font-size="20">
<text x="85" y="73">c</text><text x="190" y="73">rw-</text><text x="330" y="73">rw-</text><text x="470" y="73">---</text>
</g>
<g text-anchor="middle">
<text x="85" y="114">type</text><text x="190" y="114">owner</text><text x="330" y="114">group</text><text x="470" y="114">others</text>
</g>
<g text-anchor="middle" fill="var(--muted)" font-size="13">
<text x="85" y="132">device</text><text x="190" y="132">root</text><text x="330" y="132">dialout</text><text x="470" y="132">everyone else</text>
</g>
<text x="60" y="176"><tspan fill="var(--ok)">In dialout:</tspan> the group letters apply, and open() succeeds.</text>
<text x="60" y="202"><tspan fill="var(--bad)">Not in dialout:</tspan> the others letters apply: Permission denied.</text>
</svg>`,
    },

    {
      t: 'worked',
      title: 'Tracing a "Permission denied" to its cause',
      problem: `On a fresh Ubuntu install, \`idf.py -p /dev/ttyUSB0 flash\` fails with \`[Errno 13] Permission denied: '/dev/ttyUSB0'\`. You don't remember whether you already ran \`usermod\` last week. Work out the cause and fix it without \`sudo\` on the flashing command.`,
      steps: [
        {
          ask: 'What do you check first, and what do you expect to see?',
          md: `Whether the node exists and who may open it: \`ls -l /dev/ttyUSB0\`. It prints \`crw-rw---- 1 root dialout ...\`. The node exists, so the USB side is fine. Read and write access is limited to the owner \`root\` and the group \`dialout\`.`,
        },
        {
          ask: 'Which class of the permission string does your process fall into?',
          md: `Run \`id -nG\` in the same terminal. Say it prints \`you adm sudo plugdev\`. There's no \`dialout\`, so this session is in the "others" class, whose letters are \`---\`. That explains the error exactly.`,
        },
        {
          ask: 'Was the group never added, or has the session not caught up?',
          md: `Ask the account database instead of the session: \`getent group dialout\`. If it prints \`dialout:x:20:you\`, you were added last week and this session started before that, so you only need a new login. If your name isn't on that line, run \`sudo usermod -aG dialout "$USER"\` now, with the \`-a\`.`,
        },
        {
          ask: 'How do you confirm the fix?',
          md: `Log out of the desktop and back in, open a terminal, and run \`id -nG\` again: \`dialout\` must now appear. Then run the flash command as your normal user. If it still fails, the error message will have changed, and the new one points at the next link in the chain.`,
        },
      ],
      takeaway: `Each command answered one question: does the node exist, which class am I in, is the database or the session out of date. The same order works for any device node, including the probe nodes you'll meet in the Debugging section: read the permission string, then compare it with your session's groups.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Check your groups before you log out',
      md: `A \`usermod\` mistake doesn't show until your next login, and by then it may have taken away \`sudo\`, the tool you'd need to repair it. So after any \`usermod\`, and before you log out or reboot, ask the account database what your next session will get: \`id -nG "$USER"\` (with your user name, it reads the database, not the current session).

The list must still contain \`sudo\` and your other groups, plus the new one. If anything is missing, don't log out yet: fix it from the session you're in while it still has the old list, or ask whoever administers the machine.`,
    },

    `## udev rules: stable names and special cases

You met \`udev\` a moment ago as the service that creates device nodes. It also sets each node's owner and mode,
and it decides all of this by following rule files in \`/etc/udev/rules.d/\` and \`/usr/lib/udev/rules.d/\`. There
are three reasons you need to know it exists.

**A stable name.** With two boards connected, which one is \`ttyUSB0\` depends on which you plugged in first. A
rule can create a symbolic link with a name you choose, so the name no longer depends on the order:`,

    {
      t: 'code',
      lang: 'text',
      status: 'reviewed',
      caption: '/etc/udev/rules.d/99-bench.rules, with one rule per line. Use the IDs your own board reports in lsusb.',
      code: `SUBSYSTEM=="tty", ATTRS{idVendor}=="10c4", ATTRS{idProduct}=="ea60", SYMLINK+="bench_esp32", GROUP="dialout", MODE="0660"`,
      explain: [
        {
          lines: '1',
          md: `In a rule, comparisons use \`==\` and assignments use \`=\` or \`+=\`. So this one reads: for any \`tty\` device whose USB parent has vendor \`10c4\` and product \`ea60\`, also create \`/dev/bench_esp32\` pointing at it, and set its group and mode.

Two identical boards share the same IDs. To tell them apart, add a match on \`ATTRS{serial}\` if the bridge chip has a unique serial number (\`udevadm info -a /dev/ttyUSB0\` lists what's available).`,
        },
      ],
    },

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption: 'These apply new rules without a reboot. Replug the board afterwards.',
      code: `sudo udevadm control --reload-rules
sudo udevadm trigger
ls -l /dev/bench_esp32`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `You save the rule file above while the board is already plugged in, and run nothing else. \`ls -l /dev/bench_esp32\` says "No such file or directory". What is the most likely reason?`,
          kind: 'concept',
          choices: [
            {
              t: 'Symbolic links in /dev are visible only to root, so ls needs sudo to show it.',
              why: `The link would be an ordinary entry in \`/dev\`, readable by anyone. What it points to has permissions; the name itself isn't hidden.`,
            },
            {
              t: 'udev reads rule files only once, at boot, so the rule cannot apply until you restart the machine.',
              why: `A reboot would work, but it isn't required. udev can be told to reload its rules while it runs, which is what the two \`udevadm\` commands are for.`,
            },
            {
              t: 'The rule was never applied to a device that was already present.',
              ok: true,
              why: `udev applies rules when a device event happens. Reloading the rules and triggering (or replugging the board) gives it an event to apply the new rule to.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'A stable name for a second board',
      problem: `Your bench now has two boards plugged in: the CP210x board from the rule above, and a second board whose bridge is a CH340. \`lsusb\` shows its line as \`ID 1a86:7523\`. You want it to appear as \`/dev/bench_ch340\` whichever order you plug the boards in, and you want ModemManager to leave it alone. Write the rule, apply it, and check it.`,
      steps: [
        {
          ask: 'Which two numbers from lsusb does the rule match on?',
          md: `In \`ID 1a86:7523\`, the part before the colon is the vendor ID and the part after it is the product ID. So the matches are \`ATTRS{idVendor}=="1a86"\` and \`ATTRS{idProduct}=="7523"\`, both with \`==\` because they are comparisons.`,
        },
        {
          ask: 'What does the rule assign?',
          md: `A link name with \`SYMLINK+="bench_ch340"\`, the same group and mode as before, and the ModemManager opt-out described later in this lesson, \`ENV{ID_MM_DEVICE_IGNORE}="1"\`. As one line, added to the same rules file:

\`\`\`text
SUBSYSTEM=="tty", ATTRS{idVendor}=="1a86", ATTRS{idProduct}=="7523", SYMLINK+="bench_ch340", GROUP="dialout", MODE="0660", ENV{ID_MM_DEVICE_IGNORE}="1"
\`\`\``,
        },
        {
          ask: 'How do you make it take effect without a reboot?',
          md: `Reload and trigger, as before: \`sudo udevadm control --reload-rules\`, then \`sudo udevadm trigger\`, then unplug and replug the CH340 board so it produces a fresh event.`,
        },
        {
          ask: 'How do you check that each name points at the right board?',
          md: `\`ls -l /dev/bench_esp32 /dev/bench_ch340\`. Each is a link, and the arrow shows its target, for example \`bench_ch340 -> ttyUSB1\`. Now unplug both, plug them in the opposite order, and run it again. The \`ttyUSB\` numbers swap, and the two names still point at the right boards. That swap test is the evidence that the rule works.`,
        },
      ],
      takeaway: `Read the IDs from \`lsusb\`, match with \`==\`, assign with \`=\` or \`+=\`, reload and replug, then prove it by changing the plug-in order. If you ever have two boards with the same bridge chip, the IDs are no longer enough, and you add a match on the serial number as described above.`,
    },

    `**Debug probes.** JTAG/SWD probes (the adapters a debugger uses to control a chip) aren't serial ports. Tools such
as OpenOCD talk to them as raw USB devices, and raw USB devices are root-only by default. Probe vendors and OpenOCD
ship udev rule files that grant access.

You'll install one in the Debugging section. For now, learn to recognise the symptom: OpenOCD reports a USB access
or permission error while the probe is visible in \`lsusb\`.

**Telling other services to keep away.** That's the next topic.`,

    `## Things that steal your serial port

Two services on a desktop Ubuntu installation react when a new serial device appears, and either one can get to
your port before you do.

**brltty** is a driver for Braille displays. Some Braille displays use the same USB bridge chips as dev boards. So
on affected Ubuntu releases, brltty claims a newly attached CH340 or CP210x device, and the serial driver is
disconnected moments after it attached.

In \`dmesg -w\` you should see the converter attach to \`ttyUSB0\`, and then a line saying it is **now
disconnected**, often next to a line that mentions \`brltty\`. From your side, the port appears and then vanishes.
If you don't use a Braille display, remove the package:

\`\`\`bash
sudo apt remove brltty
\`\`\`

**ModemManager** manages mobile-broadband modems. When any new serial port appears, it may open the port and send
modem "AT" commands to see whether a modem answers.

That has two effects. For a few seconds the port is busy. And your board receives bytes it didn't expect, which can
confuse a bootloader that's waiting for a flashing tool. The symptoms are that the first flash attempt after
plugging in fails and the second works, or that stray characters arrive at boot.

If you have no mobile-broadband modem, you can stop and disable the service with
\`sudo systemctl disable --now ModemManager\`. A narrower fix is a udev rule that adds
\`ENV{ID_MM_DEVICE_IGNORE}="1"\` for your board's vendor and product IDs.

To see what has a port open right now:

\`\`\`bash
sudo fuser -v /dev/ttyUSB0
\`\`\``,

    {
      t: 'callout',
      kind: 'safe',
      title: 'Removing a service changes the whole machine',
      md: `\`apt remove brltty\` and \`systemctl disable --now ModemManager\` fix your serial port, and they also take those services away from everyone else who uses the computer. On a shared or work machine, someone may rely on a Braille display or a mobile-broadband modem, so ask before you remove either.

Prefer the narrowest fix that works: a udev rule that tells ModemManager to ignore your board's IDs touches only your board. Whatever you change, write it in your notebook with the command that undoes it (\`sudo apt install brltty\`, \`sudo systemctl enable --now ModemManager\`), so the machine can be put back the way you found it.`,
    },

    {
      t: 'callout',
      kind: 'warn',
      title: 'Virtual machines and WSL add another link to the chain',
      md: `If your Ubuntu runs inside something else, remember that a USB device belongs to the host operating system until you hand it to the guest.

- **Virtual machines (VirtualBox, VMware, UTM and similar):** attach the device to the VM through the hypervisor's USB menu or a USB filter. Many boards **reset and re-enumerate** when flashing starts, sometimes with a different product ID in bootloader mode. Without a filter that matches both identities, the device silently returns to the host in the middle of flashing. USB passthrough also adds latency, which can cause flashing timeouts at high baud rates.
- **WSL 2 on Windows:** WSL doesn't see USB devices by default. Microsoft documents how to attach them with the \`usbipd-win\` tool, which forwards a device from Windows into WSL. You must re-attach after each replug, and after each board reset that re-enumerates.
- **Docker:** a container sees only the device nodes you pass in, as they existed when the container started. Lesson 5 covers this.

For the least friction while you're learning, use Ubuntu installed directly on the machine (dual boot is fine). If you use a VM or WSL, make "is the device attached to the guest?" your first check in every serial problem.`,
    },

    {
      t: 'exercise',
      prompt: `You plug in an ESP32-C3 board by its native USB port. \`dmesg -w\` shows:

\`\`\`text
usb 1-3: New USB device found, idVendor=303a, idProduct=1001
usb 1-3: Product: USB JTAG/serial debug unit
cdc_acm 1-3:1.0: ttyACM0: USB ACM device
\`\`\`

Which device path do you give the flashing tool?`,
      hints: [
        `Look at the last line. It starts with a driver name, and it reports a node name.`,
        `Device nodes live in \`/dev\`. The driver that bound here is the CDC-ACM class driver, which isn't one of the vendor bridge drivers.`,
      ],
      answer: {
        type: 'text',
        accept: ['/dev/ttyACM0'],
        placeholder: '/dev/…',
        nudge: 'Give the full path, starting with /dev/.',
      },
      solution: `\`/dev/ttyACM0\`. The \`cdc_acm\` driver bound, so the node is an ACM device and not a \`ttyUSB\` one.

This board has no separate bridge chip. The ESP32-C3's built-in USB Serial/JTAG controller presents a standard CDC-ACM serial port (and a JTAG interface) directly.

If you had typed \`/dev/ttyUSB0\` from habit, the tool would have reported that the port doesn't exist, and you might have gone looking for a cable fault. Read the last \`dmesg\` line instead of assuming.`,
    },

    `## Putting it together: diagnose from the log

Here's some \`dmesg\` output from an Ubuntu machine on which the serial port keeps disappearing. Someone has
proposed that the cable is broken:

\`\`\`text
usb 1-2: new full-speed USB device number 9 using xhci_hcd
usb 1-2: New USB device found, idVendor=1a86, idProduct=7523
usb 1-2: Product: USB Serial
ch341 1-2:1.0: ch341-uart converter detected
usb 1-2: ch341-uart converter now attached to ttyUSB0
input: BRLTTY 6.4 Linux Screen Driver Keyboard as /devices/virtual/input/input31
usb 1-2: usbfs: interface 0 claimed by ch341 while 'brltty' sets config #1
ch341-uart ttyUSB0: ch341-uart converter now disconnected from ttyUSB0
\`\`\`

Before you read on, write down your answers to three questions. (1) Is the cable broken, and which lines prove your
answer? (2) What is the cause? (3) What is the fix, and how will you verify it?`,

    {
      t: 'exercise',
      prompt: `Answer part (2): which program is responsible for the port disappearing? Give its name.`,
      hints: [
        `Start by ruling the cable in or out. It carried enough data for the device to report a vendor ID, a product ID and a product string.`,
        `Read the two lines that come after "now attached to ttyUSB0". They name another program.`,
      ],
      answer: {
        type: 'text',
        accept: ['brltty', 'the brltty (service|daemon|package)', 'brltty (service|daemon|package)'],
        placeholder: 'program name',
      },
      solution: `**brltty.**

1. The cable is fine. Lines 1 to 5 show full enumeration and the \`ch341\` driver attaching to \`ttyUSB0\`. A charge-only cable would produce no lines at all.
2. brltty reconfigured the device ("\`'brltty' sets config #1\`"), and that made the kernel detach the serial driver ("now disconnected from ttyUSB0").
3. The fix is \`sudo apt remove brltty\` (if no Braille display is in use), then unplug and replug. To verify it, watch \`dmesg -w\`: the "now attached to ttyUSB0" line should be the last one, and \`ls -l /dev/ttyUSB0\` should show the node still present ten seconds later.

Notice what made this quick. We read the log line by line, and each line eliminated a hypothesis.`,
    },

    `## When the node is fine and the terminal is still empty

Everything in this lesson checks the left half of the chain in the figure: enumeration, driver, device node, permissions. Suppose all of that passes and still nothing arrives. Then the fault is to the right of the bridge chip, and Linux can't tell you any more. You need a test that separates the two halves, and that's the loopback test.

**The loopback test.** Take a separate USB-to-UART adapter and disconnect the target from it. Join the adapter's own TX pin to its own RX pin with one jumper wire. Then open the port in a terminal program and type.

Every character you type leaves on TX and comes straight back on RX, so it appears on the screen. There are two outcomes:

- Characters echo: the terminal program, the device node, your permissions, the driver, the cable and the adapter all work. The fault is in the wiring to the target or in the target itself.
- Nothing echoes: the fault is on the computer's side, and the checks from this lesson apply.

(A dev board with a built-in bridge has no exposed loop you can close this way without care, so use the test on standalone adapters.)

The simulated bench below starts where this lesson stops: the port opens, and the terminal is empty. Gather evidence, including the loopback test, before you choose a diagnosis. You'll learn to decode the waveforms it shows in the Protocols section. For now, read them only as "edges present" or "no edges".`,

    {
      t: 'widget',
      name: 'protocol-debug',
      props: { scenario: 'tx-rx-swapped' },
      caption:
        'This is a simulation of a bench fault. Each check you run is one observation. Before you run the next one, note which hypotheses it removed.',
    },

    {
      t: 'refs',
      items: [
        {
          title: 'Espressif: Establish serial connection with ESP32 (ESP-IDF docs source)',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/get-started/establish-serial-connection.rst',
          note: 'This page includes the dialout group step for Linux.',
        },
        {
          title: 'Espressif: USB Serial/JTAG controller console',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/usb-serial-jtag-console.rst',
        },
        {
          title: 'Microsoft: Connect USB devices to WSL',
          url: 'https://learn.microsoft.com/en-us/windows/wsl/connect-usb',
        },
        { title: 'udev(7) manual page', url: 'https://www.freedesktop.org/software/systemd/man/latest/udev.html' },
      ],
    },
  ],
  quiz: [
    {
      kind: 'concept',
      q: `\`ls -l /dev/ttyUSB0\` prints \`crw-rw---- 1 root dialout ...\`. Your user is in the groups \`sudo\` and \`plugdev\` only. What happens when a program you run tries to open the port?`,
      choices: [
        {
          t: `It opens, because members of the sudo group are administrators and may use any device.`,
          why: `Being in the \`sudo\` group lets you *run commands with sudo*. It doesn't give your ordinary processes any extra file access.`,
        },
        {
          t: `Permission denied: you are neither the owner nor in the owning group, and "others" have no access.`,
          ok: true,
          why: `The last three permission characters are \`---\`, and they apply to everyone who isn't the owner or in the group. Your process falls into that class.`,
        },
        {
          t: `It opens read-only, because any user may read a device node and only writing is restricted.`,
          why: `If others had read access, the last three characters would show \`r--\`. Here they're all dashes.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `Why must ESP-IDF's environment script be run as \`. ./export.sh\` and not \`./export.sh\`?`,
      choices: [
        {
          t: `The leading dot runs it with the privileges it needs to install tools into system directories.`,
          why: `The dot has nothing to do with privileges. It's the shell's "read and execute in this shell" command.`,
        },
        {
          t: `It must change the environment of your current shell, not of a child.`,
          ok: true,
          why: `A child process can't change its parent's environment. Sourcing the script runs its lines in the current shell, so the changes stay.`,
        },
        {
          t: `The script has no execute permission, and the dot is the shell's way to run a file that lacks it.`,
          why: `Execute permission isn't the issue. Even with it, running the script as a program would set the variables in a child shell and then discard them.`,
        },
      ],
    },
    {
      kind: 'circuit',
      q: `A board appears as \`/dev/ttyACM0\` instead of \`/dev/ttyUSB0\`. What does that tell you about its hardware?`,
      choices: [
        {
          t: `Something is misconfigured: USB serial devices should appear as ttyUSB, and ACM is a fallback name.`,
          why: `Both names are normal. Each one reflects which kernel driver is in use.`,
        },
        {
          t: `Its USB interface presents the standard CDC-ACM serial class, not a vendor-specific bridge chip's protocol.`,
          ok: true,
          why: `The \`cdc_acm\` driver creates \`ttyACM\` nodes, and the bridge-chip drivers create \`ttyUSB\` nodes.`,
        },
        {
          t: `It is a modem-class device, so it runs at a fixed baud rate that the host cannot change.`,
          why: `The node name tells you nothing about speed. It reflects the driver that bound.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `After plugging in a board, the first flashing attempt fails with "port is busy" and a second attempt ten seconds later succeeds. \`dmesg\` shows the port attached and staying attached. Which explanation fits?`,
      choices: [
        {
          t: `A charge-only cable, which delays enumeration until the second attempt.`,
          why: `With no data wires the port would never appear at all, so the second attempt couldn't succeed either.`,
        },
        {
          t: `ModemManager probing the new serial port for a few seconds after it appears.`,
          ok: true,
          why: `It opens new ports briefly to look for a modem, then lets go. That matches "busy at first, fine later".`,
        },
        {
          t: `Your user is missing from the dialout group, and the first attempt triggers the access request.`,
          why: `A missing group gives you "permission denied" every time. It wouldn't clear up by itself after ten seconds.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `You type \`sudo usermod -G dialout $USER\`, leaving out \`-a\`. What is the consequence?`,
      choices: [
        {
          t: `Nothing different: -a is the default behaviour whenever -G names a single group.`,
          why: `The flag isn't a default. It changes the meaning of \`-G\` from "add to" to "set to exactly".`,
        },
        {
          t: `All your other supplementary groups, such as sudo, are dropped at your next login.`,
          ok: true,
          why: `Without \`-a\`, \`-G\` sets the complete list. Recovering from that can require a rescue boot.`,
        },
        {
          t: `The command refuses to run and prints an error, because -G requires -a on modern systems.`,
          why: `There's no error. The command succeeds silently, and that's what makes this mistake dangerous.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `In a virtual machine, flashing starts, then fails halfway with "device disconnected". On the host OS a new USB device notification appears at the same moment. What most likely happened?`,
      choices: [
        {
          t: `The board re-enumerated during flashing and the hypervisor returned the new device to the host, not the guest.`,
          ok: true,
          why: `Passthrough works per device. When a reset changes how the board identifies itself, you need a filter that matches the new identity too.`,
        },
        {
          t: `The guest's dialout group membership is checked again when a device resets, and the check failed.`,
          why: `Group membership doesn't expire during a session, and it wouldn't make a device show up on the host.`,
        },
        {
          t: `The flashing baud rate was too low, so the transfer timed out and the device dropped off the bus.`,
          why: `A low baud rate makes flashing slow. It doesn't make a USB device move from the guest to the host.`,
        },
      ],
    },
  ],
};

export default [learning, bench, linux];
