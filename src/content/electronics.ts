// Section: Electronics and electrical engineering fundamentals.
// Lessons and labs live in ./electronics/*.js; SVG schematics in ./electronics/figures.js.
import lessonsA from './electronics/lessons-a.ts';
import lessonsB from './electronics/lessons-b.ts';
import labs from './electronics/labs.ts';
import type { Section } from '../core/types.ts';

const section: Section = {
  id: 'electronics',
  title: 'Electronics',
  track: 'hardware',
  requires: ['foundations'],
  tagline:
    "The electronics you need to understand why a circuit works, from Ohm's law through power and logic levels to finding faults.",
  intro: `
    Your firmware runs on a circuit. When a pin reads the wrong value, a board resets, or a sensor returns noise, the
    cause is as often electrical as it is a bug in your code. You can only tell which one it is if you can reason about
    the circuit.

    This section builds that reasoning from the ground up. We start with voltage, current, resistance and power, and the
    two conservation laws that govern every circuit. Then we look at the parts you'll actually use: resistors,
    capacitors, inductors, diodes and transistors. After that comes the electrical side of a microcontroller pin
    (pull-ups, logic levels, ADC, PWM), and we finish with power supplies, grounding and a method for finding faults.

    Every lesson asks you to predict before it explains, and to calculate before you build. The interactive tools are
    simulations, which means they're models with stated simplifications. The two labs take the same circuits to a real
    breadboard, where you compare your predictions with your own measurements.

    You'll notice that chip-specific limits (pin currents, thresholds, ADC ranges) are not quoted as numbers unless
    they come from a cited source. That's deliberate. Where a design depends on one of those limits, the lesson tells
    you which datasheet table to read.`,
  skills: [
    {
      id: 'elec-ohm-calc',
      name: 'Calculate voltage, current, resistance and power in a simple circuit',
      track: 'hardware',
    },
    {
      id: 'elec-kirchhoff',
      name: "Analyse a multi-branch circuit with Kirchhoff's current and voltage laws",
      track: 'hardware',
    },
    {
      id: 'elec-series-parallel',
      name: 'Reduce series and parallel resistor networks and predict each branch current and drop',
      track: 'hardware',
    },
    { id: 'elec-divider', name: 'Design a voltage divider for a given load', track: 'hardware' },
    {
      id: 'elec-signals',
      name: 'Classify a supply or signal (DC, AC, ripple, analog, digital) and judge whether it is safe to connect',
      track: 'hardware',
    },
    {
      id: 'elec-resistor-select',
      name: 'Select a resistor by value, tolerance and power rating, and read its colour code',
      track: 'hardware',
    },
    {
      id: 'elec-rc-timing',
      name: 'Calculate RC time constants for delays, debouncing and filtering',
      track: 'hardware',
    },
    { id: 'elec-led-resistor', name: 'Size a current-limiting resistor for an LED on a GPIO', track: 'hardware' },
    {
      id: 'elec-flyback',
      name: 'Protect a switch from inductive kick with a correctly oriented flyback diode',
      track: 'hardware',
    },
    {
      id: 'elec-transistor-switch',
      name: 'Design a BJT or logic-level MOSFET switch for a load a GPIO cannot drive',
      track: 'hardware',
    },
    {
      id: 'elec-pullup',
      name: 'Choose and place pull-up or pull-down resistors for inputs and open-drain buses',
      track: 'hardware',
    },
    {
      id: 'elec-level-compat',
      name: 'Check logic-level compatibility from datasheets and choose a level-shifting method',
      track: 'hardware',
    },
    {
      id: 'elec-adc',
      name: 'Convert between ADC codes and voltages and choose reference, range and sample rate',
      track: 'hardware',
    },
    {
      id: 'elec-pwm',
      name: 'Choose PWM frequency and resolution and predict the average output and ripple',
      track: 'hardware',
    },
    { id: 'elec-schematic', name: 'Read a schematic net by net and build it on a breadboard', track: 'hardware' },
    {
      id: 'elec-power-budget',
      name: 'Budget supply current, regulator heat and battery life for a design',
      track: 'hardware',
    },
    { id: 'elec-cap-select', name: 'Choose and place decoupling and bulk capacitors', track: 'hardware' },
    {
      id: 'elec-multimeter',
      name: 'Measure voltage, current, resistance and continuity with a multimeter without disturbing the circuit',
      track: 'hardware',
    },
    { id: 'elec-fault-find', name: 'Find a wiring fault using measure, hypothesise, test', track: 'hardware' },
  ],
  lessons: [...lessonsA, ...lessonsB],
  labs,
  glossary: [
    {
      term: 'Voltage',
      def: 'The difference in energy per unit of charge between two points, measured in volts (V). You always measure it *between* two points, so when someone says "the voltage at a pin" they mean between that pin and ground.',
    },
    {
      term: 'Current',
      def: 'How fast charge is flowing through a conductor or part, measured in amperes (A). One ampere is one coulomb per second. You measure it *through* a part.',
    },
    {
      term: 'Resistance',
      def: 'How much a part opposes current, measured in ohms (Ω). For a resistor, it is the ratio of the voltage across it to the current through it.',
    },
    {
      term: 'Power',
      def: 'How fast energy is being converted, measured in watts (W). P = V × I. In a resistor all of it becomes heat, and you can also write it as P = I² × R = V² / R.',
    },
    {
      term: "Ohm's law",
      def: 'V = I × R. It says the voltage across a resistor is proportional to the current through it.',
    },
    {
      term: 'Conventional current',
      def: 'The direction we take current to flow in every schematic and formula: from the more positive point to the more negative one. The electrons physically move the opposite way.',
    },
    {
      term: 'Node',
      def: 'A point where two or more parts are joined. Every point on a node is at the same voltage.',
    },
    {
      term: 'Net',
      def: 'What a schematic calls a node: a set of terminals connected by conductors. Wires that carry the same net label belong to one net, even if no line joins them on the page.',
    },
    {
      term: 'KCL',
      def: "Kirchhoff's current law: the currents flowing into a node add up to the same total as the currents flowing out of it.",
    },
    {
      term: 'KVL',
      def: "Kirchhoff's voltage law: if you go round any closed loop, the voltage rises and drops add up to zero.",
    },
    {
      term: 'Series',
      def: 'Parts connected end to end, so the same current flows through each of them. Their voltages add up, and so do their resistances.',
    },
    {
      term: 'Parallel',
      def: 'Parts connected across the same two nodes, so each one has the same voltage across it. Their currents add up, and the combined resistance comes out below the smallest member.',
    },
    {
      term: 'Voltage divider',
      def: 'Two resistors in series across a supply, with the output taken from the point where they join: Vout = Vin × R2 / (R1 + R2). The formula only holds while the load draws negligible current.',
    },
    {
      term: 'Ground',
      def: 'The node you choose as the 0 V reference for a circuit. It is also the common return path for current. It is not necessarily connected to earth.',
    },
    {
      term: 'DC',
      def: 'Direct current: a voltage or current that keeps one polarity. Batteries and regulator outputs give you DC.',
    },
    {
      term: 'AC',
      def: 'Alternating current: a voltage or current that reverses polarity periodically, typically as a sine wave. Mains electricity is AC.',
    },
    {
      term: 'RMS',
      def: 'Root mean square: the DC value that would deliver the same heating power as the AC waveform. For a sine wave it is the peak divided by √2.',
    },
    {
      term: 'Ripple',
      def: 'The unwanted AC variation that rides on top of a DC supply. It comes from, for example, a rectifier or a switching regulator.',
    },
    {
      term: 'Tolerance',
      def: 'How far a part is allowed to be from its nominal value, given as a percentage. A 10 kΩ 5 % resistor may be anywhere from 9.5 to 10.5 kΩ.',
    },
    {
      term: 'E-series',
      def: 'The standard sets of preferred component values (E6, E12, E24, E96). The values are spaced by a constant ratio so that neighbouring values just meet at their tolerance limits.',
    },
    {
      term: 'Capacitor',
      def: 'A part that stores charge: Q = C × V. Its voltage cannot change instantly, and it passes current only while its voltage is changing (I = C × dV/dt).',
    },
    {
      term: 'Time constant',
      def: 'τ = R × C. It is the time an RC circuit takes to complete 63 % of a step change. After 5 τ the change is 99 % complete.',
    },
    {
      term: 'Decoupling capacitor',
      def: 'A small ceramic capacitor (typically 100 nF) placed right at an IC supply pin. It supplies fast current demands locally and keeps switching noise off the rail. You will also see it called a bypass capacitor.',
    },
    {
      term: 'Bulk capacitor',
      def: 'A larger capacitor (10 µF to hundreds of µF) that holds a supply rail up during slower, larger current demands, such as a radio transmit burst.',
    },
    {
      term: 'Electrolytic capacitor',
      def: 'A polarised capacitor that gives you a large capacitance in a small volume. It has to be fitted the right way round. Reversed, it can overheat and burst.',
    },
    {
      term: 'Low-pass filter',
      def: 'A circuit that lets slow changes through and attenuates fast ones. The simplest one is a series resistor followed by a capacitor to ground, with cutoff fc = 1 / (2πRC).',
    },
    {
      term: 'Debounce',
      def: 'Removing the rapid, repeated transitions that mechanical switch contacts produce as they close or open. You can do it in hardware (an RC filter) or in software.',
    },
    {
      term: 'Schmitt trigger',
      def: 'An input with hysteresis, meaning its threshold for rising signals is higher than its threshold for falling ones. That way a slow or noisy edge produces a single clean transition.',
    },
    {
      term: 'Inductor',
      def: 'A coil that stores energy in a magnetic field. Its current cannot change instantly: V = L × dI/dt. Relay coils and motor windings are inductors.',
    },
    {
      term: 'Inductive kick',
      def: 'The voltage spike you get when the current through an inductor is interrupted suddenly. It is also called flyback or back-EMF.',
    },
    {
      term: 'Flyback diode',
      def: 'A diode connected across an inductive load with its cathode to the positive side. When the switch opens it gives the coil current somewhere to go, and that prevents the voltage spike.',
    },
    {
      term: 'Diode',
      def: 'A part that conducts in one direction, from anode to cathode. While it conducts, the forward voltage across it stays nearly constant.',
    },
    {
      term: 'Forward voltage',
      def: 'Vf: the voltage across a diode or LED while it conducts. It is about 0.6 to 0.7 V for silicon, 0.2 to 0.45 V for Schottky, and 1.8 to 3.4 V for LEDs depending on colour.',
    },
    {
      term: 'Schottky diode',
      def: 'A diode with a low forward voltage and fast switching. You use it for power paths, reverse-polarity protection and fast flyback.',
    },
    {
      term: 'Zener diode',
      def: 'A diode designed to conduct in reverse at a specified voltage. You use it to clamp a voltage or to provide a simple reference.',
    },
    {
      term: 'BJT',
      def: 'Bipolar junction transistor (NPN or PNP). A current into the base controls a larger current from collector to emitter. It needs a base resistor.',
    },
    {
      term: 'Saturation',
      def: 'For a BJT switch, the fully-on state. You reach it by supplying more base current than the gain requires, and in it the collector-emitter voltage is at its minimum, VCE(sat).',
    },
    {
      term: 'MOSFET',
      def: 'Metal-oxide-semiconductor field-effect transistor. A voltage between gate and source controls whether it conducts between drain and source. The gate draws no steady current.',
    },
    {
      term: 'Gate threshold voltage',
      def: 'VGS(th): the gate-source voltage at which a MOSFET only begins to conduct (typically specified at 250 µA or 1 mA). It is not the voltage at which the MOSFET is fully on.',
    },
    {
      term: 'RDS(on)',
      def: 'The drain-source resistance of a MOSFET when it is fully on. The datasheet always gives it at a stated gate voltage. The conduction loss is I² × RDS(on).',
    },
    {
      term: 'Low-side switch',
      def: 'A switch placed between the load and ground. This is the usual arrangement for an N-MOSFET or NPN driven from a GPIO.',
    },
    {
      term: 'High-side switch',
      def: 'A switch placed between the supply and the load, usually a P-channel MOSFET. The load stays connected to ground.',
    },
    {
      term: 'Pull-up resistor',
      def: 'A resistor from a signal to the positive rail. It gives the signal a defined high level when nothing is driving it.',
    },
    {
      term: 'Pull-down resistor',
      def: 'A resistor from a signal to ground. It gives the signal a defined low level when nothing is driving it.',
    },
    {
      term: 'Floating input',
      def: 'An input with nothing defining its voltage. It reads unpredictably, and it can draw extra supply current.',
    },
    {
      term: 'Push-pull output',
      def: 'An output with two transistors, so it actively drives both high and low. Two push-pull outputs must never drive the same wire to opposite levels.',
    },
    {
      term: 'Open-drain',
      def: 'An output that can only pull its line low or let go of it. A pull-up resistor supplies the high level, which is why several devices can share the line safely. For BJT outputs the same idea is called open-collector.',
    },
    {
      term: 'Strapping pin',
      def: 'A pin whose level the chip samples at reset to select a boot option. Any external circuitry on it must not disturb that level during reset.',
    },
    {
      term: 'Logic level',
      def: 'The voltage ranges that a logic family reads as 0 and as 1. VIL and VIH define them for inputs, and VOL and VOH define them for outputs.',
    },
    {
      term: 'VIH / VIL',
      def: 'The input thresholds. VIH is the lowest voltage guaranteed to be read as high, and VIL is the highest voltage guaranteed to be read as low. Between the two, the result is undefined.',
    },
    {
      term: 'VOH / VOL',
      def: 'The output levels. VOH is the lowest voltage an output produces for a high, and VOL is the highest it produces for a low, each at a stated load current.',
    },
    {
      term: 'Noise margin',
      def: 'The gap between what a driver guarantees and what a receiver requires (VOH − VIH, and VIL − VOL). It tells you how much noise the link can tolerate.',
    },
    {
      term: '5 V tolerant',
      def: 'Describes a pin on a lower-voltage chip that is specified to accept 5 V at its input without damage. It is a property of one pin on one chip, stated in the datasheet. You must check it and never assume it.',
    },
    {
      term: 'Level shifter',
      def: 'A circuit that translates a signal from one logic voltage to another. It can be a divider, a buffer from a suitable logic family, a MOSFET circuit for open-drain lines, or a dedicated translator IC.',
    },
    {
      term: 'Analog signal',
      def: 'A signal where the exact voltage carries the information, such as the output of a sensor.',
    },
    {
      term: 'Digital signal',
      def: 'A signal that carries information as one of two voltage ranges. Underneath, it is still an analog voltage, with rise times, overshoot and noise.',
    },
    {
      term: 'ADC',
      def: 'Analog-to-digital converter. It produces an integer proportional to the ratio of the input voltage to a reference voltage.',
    },
    {
      term: 'DAC',
      def: 'Digital-to-analog converter. It produces a voltage proportional to an integer code times a reference voltage.',
    },
    {
      term: 'Resolution',
      def: 'The number of bits a converter has, which sets the number of distinct codes (2^N). It is not the same thing as accuracy.',
    },
    {
      term: 'LSB',
      def: 'Least significant bit. For a converter, it means the voltage step between adjacent codes: Vref / 2^N.',
    },
    {
      term: 'Reference voltage',
      def: 'Vref: the voltage an ADC or DAC compares against. Any error in the reference shows up directly in every conversion.',
    },
    {
      term: 'Quantisation',
      def: 'Rounding a continuous voltage to the nearest converter code. It gives every reading an inherent uncertainty of up to one LSB.',
    },
    { term: 'Sample rate', def: 'How many conversions an ADC makes per second.' },
    {
      term: 'Nyquist frequency',
      def: 'Half the sample rate. It is the highest signal frequency you can represent without aliasing.',
    },
    {
      term: 'Aliasing',
      def: 'A false lower frequency that appears in sampled data when the input contains frequencies above the Nyquist frequency.',
    },
    {
      term: 'Source impedance',
      def: "The resistance of whatever is driving a node. A source with high impedance cannot charge an ADC's sampling capacitor quickly, and it cannot hold a voltage steady against a load.",
    },
    {
      term: 'Attenuation (ADC)',
      def: 'A selectable reduction of the input signal ahead of an ADC. It extends the voltage range the ADC can measure, as on the ESP32 family.',
    },
    {
      term: 'PWM',
      def: 'Pulse-width modulation: switching an output between on and off at a fixed frequency, and varying the fraction of the time it spends on.',
    },
    {
      term: 'Duty cycle',
      def: 'The fraction of a PWM period for which the output is high, given as a percentage. The average voltage is duty × high level.',
    },
    {
      term: 'Modulation',
      def: 'Varying some property of a signal (pulse width, amplitude, frequency, phase) so that the signal carries information.',
    },
    {
      term: 'Breadboard',
      def: 'A solderless prototyping board. Its holes are joined internally in columns of five, and it has long rails for power.',
    },
    {
      term: 'Schematic',
      def: 'A diagram that uses standard symbols to show which component terminals are electrically connected. It does not show the physical layout.',
    },
    {
      term: 'Linear regulator',
      def: 'A regulator that holds its output steady by dropping the excess voltage across a series transistor. It dissipates (Vin − Vout) × I as heat.',
    },
    {
      term: 'LDO',
      def: 'Low-dropout regulator: a linear regulator that still works when the difference between its input and output voltage is small.',
    },
    {
      term: 'Dropout voltage',
      def: 'The smallest difference between input and output voltage at which a linear regulator can still regulate.',
    },
    {
      term: 'Switching regulator',
      def: 'A regulator that moves energy in switched packets through an inductor. It is efficient (typically 85 to 95 %) but noisier than a linear one. A buck steps the voltage down, and a boost steps it up.',
    },
    {
      term: 'Thermal resistance',
      def: "θJA, in °C per watt. It tells you how far a part's internal temperature rises above ambient for each watt it dissipates.",
    },
    {
      term: 'Brown-out',
      def: "A temporary fall of the supply voltage below a chip's minimum operating voltage. A brown-out detector holds the chip in reset while this is happening.",
    },
    {
      term: 'Short circuit',
      def: 'A low-resistance connection that should not be there. The most serious kind is between a supply rail and ground.',
    },
    {
      term: 'Open circuit',
      def: 'A break in a path that should be connected. No current flows, and the full available voltage appears across the break.',
    },
    {
      term: 'Common ground',
      def: 'A ground connection shared between boards or supplies. It gives their signal voltages the same reference and gives the currents a return path.',
    },
    {
      term: 'Ground loop',
      def: 'A closed loop formed when there is more than one ground path between pieces of equipment. Induced or circulating current in the loop adds noise to signals.',
    },
    {
      term: 'Star ground',
      def: 'A grounding arrangement where separate return paths meet at a single point. That keeps heavy currents out of the ground wiring that sensitive signals use.',
    },
    {
      term: 'Multimeter',
      def: 'An instrument that measures voltage (connected in parallel), current (connected in series), and resistance and continuity (with the circuit unpowered).',
    },
    {
      term: 'Continuity',
      def: 'A multimeter mode that beeps when the resistance between the probes is very low. You use it, with the power off, to check connections and find shorts.',
    },
  ],
  troubleshooting: [
    {
      symptom: 'Your board resets when Wi-Fi starts, or when a motor, servo or relay switches',
      area: 'Power',
      causes:
        'During the current peak the supply voltage dips below the brown-out threshold. The usual sources are a thin or long USB cable, a weak port or unpowered hub, too little bulk capacitance near the module, a regulator in dropout, or a motor that shares the logic supply.',
      fix: 'Measure the rail at the module while the load switches. Use a short, thick cable and a supply rated for the peak current. Add bulk capacitance (tens to hundreds of µF) close to the module. Give motors and servos their own supply, with the grounds joined at one point.',
    },
    {
      symptom: 'The LED does not light',
      area: 'LED',
      causes:
        "There are several candidates. The LED may be reversed (you'll see the full supply across the LED and 0 V across the resistor). There may be no supply reaching the circuit (0 V across both). The resistor may be far too large. The LED's forward voltage may be close to or above the supply. Or the firmware may be driving the opposite polarity to the wiring (an active-low LED).",
      fix: 'Measure across the LED and across the resistor, then use the table in the lesson on faults to tell the cases apart. Depending on what you find, reverse the LED, restore the supply or ground path, or recalculate the resistor.',
    },
    {
      symptom: 'The LED is very bright, the pin voltage is pulled below 3.3 V, or the LED or pin fails after a while',
      area: 'LED',
      causes:
        'Either there is no current-limiting resistor, or the resistor is shorted out because both of its leads sit in the same breadboard strip.',
      fix: 'Remove power. Fit a series resistor R = (Vsupply − Vf) / I, with its two leads in different strips. Afterwards, check that the pin still works.',
    },
    {
      symptom: 'A button input reads random values or changes when your hand comes near',
      area: 'GPIO',
      causes:
        'The input is floating. Either there is no pull-up or pull-down, or the internal pull is not enabled, or the pin has no internal pull resistors at all (for example GPIO34 to GPIO39 on the original ESP32).',
      fix: 'Add an external 10 kΩ pull-up or pull-down, or enable the internal one where the pin has it. Then confirm with a meter that the released level sits solidly at a rail.',
    },
    {
      symptom: 'A button input never changes',
      area: 'GPIO',
      causes:
        'The tactile button may be rotated so that its internally joined legs bridge the strips (so it always reads as pressed), or the button may not actually be in the path (so it never reads as pressed). The other possibility is that the pull resistor goes to the same rail as the switch.',
      fix: 'With the power off, use the continuity range to find which pair of legs switches. Then check that the resistor goes to one rail and the switch goes to the other.',
    },
    {
      symptom: 'One button press is registered several times',
      area: 'GPIO',
      causes: 'This is contact bounce: the contacts open and close several times within a few milliseconds.',
      fix: 'Debounce in software (ignore edges for 10 to 20 ms, or require several samples that agree), or add an RC filter and use an input with hysteresis.',
    },
    {
      symptom: 'Two boards cannot communicate although each works alone',
      area: 'Grounding',
      causes:
        'They may have no common ground, in which case the receiver has no reference for the signal. Otherwise TX and RX may not be crossed, or the logic voltages may be incompatible.',
      fix: 'Connect the grounds first. Then check the TX-to-RX wiring, and compare VOH and VIH from the two datasheets.',
    },
    {
      symptom: 'A MOSFET or transistor gets hot and the load runs weakly',
      area: 'Switching',
      causes:
        'The transistor is only partly on. For a MOSFET, that means RDS(on) is not specified at the gate voltage you have available (the part is "logic level" for 5 V, not for 3.3 V). For a BJT, it means there is too little base current to saturate it.',
      fix: 'Choose a MOSFET with RDS(on) specified at VGS = 2.5 V or lower, or drive the gate from a higher voltage. For a BJT, reduce the base resistor so that IB is IC / 10 to IC / 20, while staying within the pin limit.',
    },
    {
      symptom: 'A load switches on by itself during reset, boot or programming',
      area: 'Switching',
      causes:
        'While the microcontroller pin is high-impedance, nothing is holding the MOSFET gate (or transistor base), so it floats.',
      fix: 'Fit an external pull-down (10 to 100 kΩ) from gate to source so that the default state is off. Avoid using strapping pins for this purpose.',
    },
    {
      symptom: 'A transistor or the microcontroller dies, or the board resets, when a relay or motor switches off',
      area: 'Switching',
      causes:
        'This is inductive kick. Either there is no flyback diode, or the diode is fitted the wrong way round, or the diode is too slow for PWM.',
      fix: 'Fit a diode across the coil with its cathode to the positive supply. For PWM, use a Schottky or fast-recovery diode rated for the load current.',
    },
    {
      symptom: 'The regulator is too hot to touch',
      area: 'Power',
      causes:
        'A linear regulator dissipates (Vin − Vout) × I. Either the input voltage is too high for the current being drawn, or there is a short or an overload on the output.',
      fix: 'Calculate the dissipation, and from θJA the temperature rise. Then lower the input voltage, reduce the load, add copper or a heatsink, or change to a switching regulator. If the output voltage is low as well, look for a short.',
    },
    {
      symptom: 'The 3.3 V rail measures low (for example 2.9 V) on battery power',
      area: 'Power',
      causes:
        'The regulator is in dropout, which means the battery voltage is less than the output voltage plus the dropout voltage.',
      fix: 'Use a regulator with a lower dropout at your load current, or a buck-boost converter. Check which regulator is on your development board before you assume it suits a lithium cell.',
    },
    {
      symptom: 'The supply rail collapses to near 0 V, the USB port disconnects, or something gets hot',
      area: 'Power',
      causes:
        'There is a short circuit between supply and ground. Look for a jumper in the wrong row, a solder bridge, a polarised capacitor or IC fitted backwards, or two outputs fighting each other.',
      fix: 'Disconnect power immediately. With the power off, measure the resistance from rail to ground. Then disconnect sections one at a time (half-splitting) until the resistance rises.',
    },
    {
      symptom: 'An electrolytic capacitor is hot, bulging or has vented',
      area: 'Components',
      causes: 'It was fitted with reversed polarity, or it was operated above its rated voltage.',
      fix: 'Disconnect power and replace the part. Do not reuse it. On aluminium electrolytics the stripe marks the negative lead. Choose a voltage rating with margin above the highest voltage present.',
    },
    {
      symptom: 'Part of the breadboard has no power',
      area: 'Breadboard',
      causes:
        'The power rails are split in the middle of the board, or the rails on the two sides have not been joined to each other.',
      fix: 'Check continuity along the rail. Bridge the gap with a jumper, and link the rails on both sides.',
    },
    {
      symptom: 'The circuit works only when the board or a wire is pressed or held',
      area: 'Breadboard',
      causes:
        'You have an intermittent contact. It can come from worn breadboard clips, thin component leads, a broken jumper wire, or a part that is not pushed fully home.',
      fix: 'Move the part to fresh holes, replace the jumper, and check with the continuity range while you flex the wire. For anything that has to last, solder it.',
    },
    {
      symptom: 'ADC readings are noisy, varying by tens of millivolts',
      area: 'ADC',
      causes:
        'Noise is coupling in from the radio, from digital switching or from the supply. Other causes are a high-impedance source with no capacitor at the pin, and a reference derived from a noisy rail.',
      fix: 'Add 100 nF from the ADC pin to ground, close to the pin. Average several samples. Keep analog wires short and away from switching signals. Use the calibration functions that the vendor SDK provides.',
    },
    {
      symptom: 'ADC readings are steady but wrong, or flatten near the ends of the range',
      area: 'ADC',
      causes:
        'The conversion may assume the wrong reference value. The input may be outside the range that the selected attenuation measures accurately. The converter may be non-linear near the rails. The source impedance may be too high. Or the divider resistors may be off by their tolerance.',
      fix: 'Scale the signal into the middle of the recommended range for the attenuation you chose. Use the vendor calibration API instead of code × Vref / maximum. Add a capacitor at the pin. Calibrate against a multimeter at one or two points.',
    },
    {
      symptom: 'The ADC returns errors or nonsense once Wi-Fi is enabled (original ESP32)',
      area: 'ADC',
      causes: 'The pin belongs to ADC2, and the Wi-Fi driver uses ADC2 as well.',
      fix: 'Move the signal to an ADC1 pin. Check the ADC documentation for your specific chip, because this differs across the family.',
    },
    {
      symptom: 'A divider output is lower than you calculated',
      area: 'Circuit',
      causes:
        'The load (an input resistance, another resistor, an ADC taking a sample) sits in parallel with the lower resistor and pulls the output down.',
      fix: 'Recalculate with the load included. Then use lower divider resistances (at least ten times lower than the load), or buffer the output.',
    },
    {
      symptom: 'A 3.3 V part gets warm or fails after being connected to a 5 V module',
      area: 'Logic levels',
      causes:
        "A 5 V signal is driving a pin that is not 5 V tolerant. Current flows through the pin's protection diode into the 3.3 V rail.",
      fix: 'Check the absolute maximum ratings. Add a divider (for one-way signals), a MOSFET level shifter (for open-drain buses) or a translator IC. Also check whether the module can run from 3.3 V, which removes the problem.',
    },
    {
      symptom: 'A 5 V device ignores or misreads signals from a 3.3 V microcontroller',
      area: 'Logic levels',
      causes: "The 5 V device's VIH (often 0.7 × VDD = 3.5 V) is above anything a 3.3 V output can produce.",
      fix: 'Insert a 74AHCT or 74HCT buffer powered from 5 V, or a level translator. Do not rely on it because it happened to work with one sample.',
    },
    {
      symptom: 'An I2C bus gives occasional NACKs or corrupt data, worse with long wires or more devices',
      area: 'Bus',
      causes:
        'The pull-ups may be too weak for the bus capacitance (the rising edges are slow). There may be too many pull-ups in parallel (the line cannot be pulled down to a valid low). Or there may be no pull-ups at all.',
      fix: 'Work out the parallel value of all the pull-ups on the bus. Keep it between the minimum (about 1 kΩ at 3.3 V) and the maximum set by rise time and capacitance. Shorten the wires or lower the clock rate.',
    },
    {
      symptom: 'A sensor reading shifts whenever a motor or LED strip switches on',
      area: 'Grounding',
      causes:
        "The heavy load's return current shares a ground wire with the sensor, and that shifts the sensor's reference. The other possibility is that the supply sags and takes the ADC reference with it.",
      fix: 'Give the heavy load its own supply and return wires, and join them to logic ground at a single point near the source. Measure the voltage between the two "grounds" while the load runs.',
    },
    {
      symptom: 'A PWM-driven motor or coil whines audibly',
      area: 'PWM',
      causes: 'The PWM frequency is within the audible range, and the windings vibrate at that frequency.',
      fix: 'Raise the PWM frequency to about 20 kHz or above, accepting the lower duty resolution that comes with it, and make sure the flyback diode is a fast type.',
    },
    {
      symptom: 'A servo jitters or the board resets when the servo moves',
      area: 'Power',
      causes:
        "The servo is powered from the microcontroller board's regulator, which cannot supply its start-up current. Otherwise the grounds are not joined, or the timer resolution is too coarse.",
      fix: 'Power the servo from a separate supply sized for its stall current, with a bulk capacitor at the servo and the grounds connected. Use a high-resolution timer setting at 50 Hz.',
    },
    {
      symptom:
        'The multimeter reads 0 A, or the circuit stops working when you insert the meter to measure current',
      area: 'Measurement',
      causes:
        "The fuse on the meter's current range is blown. That typically happens when you measure a voltage with the lead left in the current socket.",
      fix: 'Replace the fuse with one of the same type and rating. Return the red lead to the voltage socket immediately after every current measurement.',
    },
  ],
  refs: [
    {
      org: 'Espressif',
      title: 'ESP32 Series Datasheet',
      url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf',
      note: 'Where to find the absolute maximum ratings, DC characteristics and current consumption. The host could not be reached from the authoring environment, so verify the link.',
    },
    {
      org: 'Espressif',
      title: 'ESP32 Hardware Design Guidelines',
      url: 'https://www.espressif.com/sites/default/files/documentation/esp32_hardware_design_guidelines_en.pdf',
      note: 'Covers power supply, decoupling and strapping pins. The host could not be reached from the authoring environment, so verify the link.',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF GPIO documentation: ESP32 pin restrictions',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/gpio/esp32.inc',
      note: 'Lists the strapping pins and input-only pins, and explains ADC2 and Wi-Fi.',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF ADC oneshot driver',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/adc/adc_oneshot.rst',
      note: 'Covers attenuation, and how ADC2 is arbitrated with Wi-Fi.',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF LEDC (PWM) driver',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/ledc.rst',
      note: 'Shows how frequency trades against duty resolution.',
    },
    {
      org: 'NXP',
      title: 'UM10204: I2C-bus specification and user manual',
      url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
      note: 'The electrical requirements of an open-drain bus, and how to size its pull-ups.',
    },
    {
      org: 'NXP',
      title: 'AN10441: Level shifting techniques in I2C-bus design',
      url: 'https://www.nxp.com/docs/en/application-note/AN10441.pdf',
      note: 'Describes the bidirectional MOSFET level shifter.',
    },
    {
      org: 'Texas Instruments',
      title: 'SLVA689: I2C Bus Pullup Resistor Calculation',
      url: 'https://www.ti.com/lit/an/slva689/slva689.pdf',
    },
    {
      org: 'Texas Instruments',
      title: 'SCBA004: Implications of Slow or Floating CMOS Inputs',
      url: 'https://www.ti.com/lit/an/scba004e/scba004e.pdf',
    },
    {
      org: 'Texas Instruments',
      title: 'SNVA558: Linear and Switching Voltage Regulator Fundamentals',
      url: 'https://www.ti.com/lit/an/snva558/snva558.pdf',
    },
    {
      org: 'Texas Instruments',
      title: 'SLVA079: Understanding the Terms and Definitions of LDO Voltage Regulators',
      url: 'https://www.ti.com/lit/an/slva079/slva079.pdf',
    },
    {
      org: 'Texas Instruments',
      title: 'SLVA139: Reverse Current/Battery Protection Circuits',
      url: 'https://www.ti.com/lit/an/slva139/slva139.pdf',
    },
    {
      org: 'Texas Instruments',
      title: "Analog Engineer's Pocket Reference",
      url: 'https://www.ti.com/seclit/eb/slyw038c/slyw038c.pdf',
      note: 'A handy source for standard values, formulas and conductor resistance.',
    },
    {
      org: 'Analog Devices',
      title: 'MT-101: Decoupling Techniques',
      url: 'https://www.analog.com/media/en/training-seminars/tutorials/MT-101.pdf',
    },
    {
      org: 'Analog Devices',
      title: 'MT-002: What the Nyquist Criterion Means to Your Sampled Data System Design',
      url: 'https://www.analog.com/media/en/training-seminars/tutorials/MT-002.pdf',
    },
    {
      org: 'Analog Devices',
      title: 'MT-031: Grounding Data Converters and Solving the Mystery of "AGND" and "DGND"',
      url: 'https://www.analog.com/media/en/training-seminars/tutorials/MT-031.pdf',
    },
    {
      org: 'STMicroelectronics',
      title: 'AN2834: How to get the best ADC accuracy in STM32 microcontrollers',
      url: 'https://www.st.com/resource/en/application_note/an2834-how-to-get-the-best-adc-accuracy-in-stm32-microcontrollers-stmicroelectronics.pdf',
      note: 'Explains the effects of source impedance and the reference. It is written for STM32, but the principles are general.',
    },
    {
      org: 'USB-IF',
      title: 'USB 2.0 Specification',
      url: 'https://www.usb.org/document-library/usb-20-specification',
      note: 'Chapter 7 gives the bus-power current limits.',
    },
    {
      org: 'IEC',
      title: 'IEC 60063: Preferred number series for resistors and capacitors',
      url: 'https://webstore.iec.ch/en/publication/22025',
    },
    {
      org: 'MIT OpenCourseWare',
      title: '6.002 Circuits and Electronics',
      url: 'https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/',
      note: 'A full university treatment of the circuit laws from the first lessons.',
    },
  ],
};
export default section;
