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
    "Electronics and electrical engineering fundamentals: why a circuit works, from Ohm's law to power, logic levels and fault-finding.",
  intro: `
    Firmware runs on a circuit. When a pin reads the wrong value, a board resets, or a sensor returns noise, the cause is
    as often electrical as it is a bug in the code, and you can only tell which if you can reason about the circuit.

    This section builds that reasoning from the ground up. It starts with voltage, current, resistance and power, and the
    two conservation laws that govern every circuit. It then covers the parts you will actually use (resistors, capacitors,
    inductors, diodes, transistors), the electrical side of a microcontroller pin (pull-ups, logic levels, ADC, PWM), and
    finishes with power supplies, grounding and a method for finding faults.

    Every lesson asks you to predict before it explains, and to calculate before you build. The interactive tools are
    simulations: models with stated simplifications. The two labs take the same circuits to a real breadboard, where you
    compare your predictions with your own measurements.

    Chip-specific limits (pin currents, thresholds, ADC ranges) are deliberately not quoted as numbers unless they come
    from a cited source. Where a design depends on one, the lesson tells you which datasheet table to read.`,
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
      def: 'The energy difference per unit charge between two points, in volts (V). Always measured *between* two points; "the voltage at a pin" means between that pin and ground.',
    },
    {
      term: 'Current',
      def: 'The rate of flow of charge through a conductor or part, in amperes (A). One ampere is one coulomb per second. Measured *through* a part.',
    },
    {
      term: 'Resistance',
      def: 'Opposition to current, in ohms (Ω). For a resistor, the ratio of the voltage across it to the current through it.',
    },
    {
      term: 'Power',
      def: 'The rate of energy conversion, in watts (W). P = V × I. In a resistor it becomes heat: P = I² × R = V² / R.',
    },
    { term: "Ohm's law", def: 'V = I × R. The voltage across a resistor is proportional to the current through it.' },
    {
      term: 'Conventional current',
      def: 'The direction current is taken to flow in all schematics and formulas: from the more positive point to the more negative one. Electrons physically move the opposite way.',
    },
    { term: 'Node', def: 'A point where two or more parts are joined. All points on a node are at the same voltage.' },
    {
      term: 'Net',
      def: 'The schematic term for a node: a set of terminals connected by conductors. Wires with the same net label belong to one net even if no line joins them.',
    },
    {
      term: 'KCL',
      def: "Kirchhoff's current law: the currents flowing into a node equal the currents flowing out of it.",
    },
    { term: 'KVL', def: "Kirchhoff's voltage law: the voltage rises and drops round any closed loop add up to zero." },
    {
      term: 'Series',
      def: 'Parts connected end to end so that the same current flows through each. Their voltages add; resistances add.',
    },
    {
      term: 'Parallel',
      def: 'Parts connected across the same two nodes, so that each has the same voltage. Their currents add; the combined resistance is below the smallest member.',
    },
    {
      term: 'Voltage divider',
      def: 'Two resistors in series across a supply, with the output taken at their junction: Vout = Vin × R2 / (R1 + R2). Valid only while the load draws negligible current.',
    },
    {
      term: 'Ground',
      def: 'The node chosen as the 0 V reference for a circuit, and the common return path for current. Not necessarily connected to earth.',
    },
    {
      term: 'DC',
      def: 'Direct current: a voltage or current that keeps one polarity. Batteries and regulator outputs are DC.',
    },
    {
      term: 'AC',
      def: 'Alternating current: a voltage or current that reverses polarity periodically, typically as a sine wave. Mains electricity is AC.',
    },
    {
      term: 'RMS',
      def: 'Root mean square: the DC value that would deliver the same heating power. For a sine wave, peak divided by √2.',
    },
    {
      term: 'Ripple',
      def: 'The unwanted AC variation riding on a DC supply, for example from a rectifier or a switching regulator.',
    },
    {
      term: 'Tolerance',
      def: 'The permitted deviation of a part from its nominal value, as a percentage. A 10 kΩ 5 % resistor may be anywhere from 9.5 to 10.5 kΩ.',
    },
    {
      term: 'E-series',
      def: 'The standard sets of preferred component values (E6, E12, E24, E96), spaced by a constant ratio so that adjacent values just meet at their tolerance limits.',
    },
    {
      term: 'Capacitor',
      def: 'A part that stores charge: Q = C × V. Its voltage cannot change instantly; it passes current only while its voltage is changing (I = C × dV/dt).',
    },
    {
      term: 'Time constant',
      def: 'τ = R × C. The time for an RC circuit to complete 63 % of a step change. After 5 τ the change is 99 % complete.',
    },
    {
      term: 'Decoupling capacitor',
      def: 'A small ceramic capacitor (typically 100 nF) placed at an IC supply pin to supply fast current demands locally and keep switching noise off the rail. Also called a bypass capacitor.',
    },
    {
      term: 'Bulk capacitor',
      def: 'A larger capacitor (10 µF to hundreds of µF) that holds a supply rail up during slower, larger current demands such as a radio transmit burst.',
    },
    {
      term: 'Electrolytic capacitor',
      def: 'A polarised capacitor offering large capacitance in a small volume. It must be fitted the right way round; reversed, it can overheat and burst.',
    },
    {
      term: 'Low-pass filter',
      def: 'A circuit that passes slow changes and attenuates fast ones. The simplest is a series resistor followed by a capacitor to ground, with cutoff fc = 1 / (2πRC).',
    },
    {
      term: 'Debounce',
      def: 'Removing the rapid, repeated transitions produced by mechanical switch contacts as they close or open, in hardware (RC filter) or software.',
    },
    {
      term: 'Schmitt trigger',
      def: 'An input with hysteresis: a higher threshold for rising signals than for falling ones, so that slow or noisy edges produce a single clean transition.',
    },
    {
      term: 'Inductor',
      def: 'A coil that stores energy in a magnetic field. Its current cannot change instantly: V = L × dI/dt. Relay coils and motor windings are inductors.',
    },
    {
      term: 'Inductive kick',
      def: 'The voltage spike produced when current through an inductor is interrupted suddenly. Also called flyback or back-EMF.',
    },
    {
      term: 'Flyback diode',
      def: 'A diode connected across an inductive load, cathode to the positive side, that gives the coil current a path when the switch opens and so prevents the voltage spike.',
    },
    {
      term: 'Diode',
      def: 'A part that conducts in one direction, from anode to cathode, with a nearly constant forward voltage while conducting.',
    },
    {
      term: 'Forward voltage',
      def: 'Vf: the voltage across a conducting diode or LED. About 0.6–0.7 V for silicon, 0.2–0.45 V for Schottky, 1.8–3.4 V for LEDs depending on colour.',
    },
    {
      term: 'Schottky diode',
      def: 'A diode with a low forward voltage and fast switching, used for power paths, reverse-polarity protection and fast flyback.',
    },
    {
      term: 'Zener diode',
      def: 'A diode designed to conduct in reverse at a specified voltage, used to clamp or provide a simple reference.',
    },
    {
      term: 'BJT',
      def: 'Bipolar junction transistor (NPN or PNP). A current into the base controls a larger current from collector to emitter. Needs a base resistor.',
    },
    {
      term: 'Saturation',
      def: 'For a BJT switch: the fully-on state, reached by supplying more base current than the gain requires, where the collector-emitter voltage is at its minimum, VCE(sat).',
    },
    {
      term: 'MOSFET',
      def: 'Metal-oxide-semiconductor field-effect transistor. A voltage between gate and source controls conduction between drain and source. The gate draws no steady current.',
    },
    {
      term: 'Gate threshold voltage',
      def: 'VGS(th): the gate-source voltage at which a MOSFET just begins to conduct (typically specified at 250 µA or 1 mA). Not the voltage at which it is fully on.',
    },
    {
      term: 'RDS(on)',
      def: 'The drain-source resistance of a MOSFET when fully on, always specified at a stated gate voltage. Conduction loss is I² × RDS(on).',
    },
    {
      term: 'Low-side switch',
      def: 'A switch placed between the load and ground. The usual arrangement for an N-MOSFET or NPN driven from a GPIO.',
    },
    {
      term: 'High-side switch',
      def: 'A switch placed between the supply and the load, usually a P-channel MOSFET. The load stays connected to ground.',
    },
    {
      term: 'Pull-up resistor',
      def: 'A resistor from a signal to the positive rail that gives the signal a defined high level when nothing drives it.',
    },
    {
      term: 'Pull-down resistor',
      def: 'A resistor from a signal to ground that gives the signal a defined low level when nothing drives it.',
    },
    {
      term: 'Floating input',
      def: 'An input with nothing defining its voltage. It reads unpredictably and can draw extra supply current.',
    },
    {
      term: 'Push-pull output',
      def: 'An output with two transistors that actively drives both high and low. Two push-pull outputs must never drive the same wire to opposite levels.',
    },
    {
      term: 'Open-drain',
      def: 'An output that can only pull its line low or release it. A pull-up resistor supplies the high level, so several devices can share the line safely. Called open-collector for BJT outputs.',
    },
    {
      term: 'Strapping pin',
      def: 'A pin whose level is sampled at reset to select a boot option. External circuitry on it must not disturb that level during reset.',
    },
    {
      term: 'Logic level',
      def: 'The voltage ranges a logic family interprets as 0 and 1, defined by VIL and VIH for inputs and VOL and VOH for outputs.',
    },
    {
      term: 'VIH / VIL',
      def: 'Input thresholds: VIH is the lowest voltage guaranteed to be read as high; VIL the highest voltage guaranteed to be read as low. Between them the result is undefined.',
    },
    {
      term: 'VOH / VOL',
      def: 'Output levels: VOH is the lowest voltage an output produces for a high, VOL the highest for a low, each at a stated load current.',
    },
    {
      term: 'Noise margin',
      def: 'The difference between what a driver guarantees and what a receiver requires (VOH − VIH, and VIL − VOL). The amount of noise a link tolerates.',
    },
    {
      term: '5 V tolerant',
      def: 'Said of a pin on a lower-voltage chip that is specified to accept 5 V at its input without damage. A per-pin, per-chip datasheet property that must be checked, never assumed.',
    },
    {
      term: 'Level shifter',
      def: 'A circuit that translates a signal from one logic voltage to another: a divider, a buffer from a suitable logic family, a MOSFET circuit for open-drain lines, or a dedicated translator IC.',
    },
    { term: 'Analog signal', def: 'A signal whose exact voltage carries the information, such as a sensor output.' },
    {
      term: 'Digital signal',
      def: 'A signal that carries information as one of two voltage ranges. It is still an analog voltage with rise times, overshoot and noise.',
    },
    {
      term: 'ADC',
      def: 'Analog-to-digital converter. Produces an integer proportional to the ratio of the input voltage to a reference voltage.',
    },
    {
      term: 'DAC',
      def: 'Digital-to-analog converter. Produces a voltage proportional to an integer code times a reference voltage.',
    },
    {
      term: 'Resolution',
      def: 'The number of bits of a converter, and so the number of distinct codes (2^N). Not the same as accuracy.',
    },
    {
      term: 'LSB',
      def: 'Least significant bit. For a converter, the voltage step between adjacent codes: Vref / 2^N.',
    },
    {
      term: 'Reference voltage',
      def: 'Vref: the voltage an ADC or DAC compares against. Any error in the reference appears directly in every conversion.',
    },
    {
      term: 'Quantisation',
      def: 'The rounding of a continuous voltage to the nearest converter code, giving an inherent uncertainty of up to one LSB.',
    },
    { term: 'Sample rate', def: 'The number of ADC conversions per second.' },
    {
      term: 'Nyquist frequency',
      def: 'Half the sample rate: the highest signal frequency that can be represented without aliasing.',
    },
    {
      term: 'Aliasing',
      def: 'The appearance of a false lower frequency in sampled data when the input contains frequencies above the Nyquist frequency.',
    },
    {
      term: 'Source impedance',
      def: "The resistance of whatever drives a node. A high source impedance cannot charge an ADC's sampling capacitor quickly, or hold a voltage against a load.",
    },
    {
      term: 'Attenuation (ADC)',
      def: 'A selectable reduction of the input signal ahead of an ADC that extends its measurable voltage range, as on the ESP32 family.',
    },
    {
      term: 'PWM',
      def: 'Pulse-width modulation: switching an output between on and off at a fixed frequency and varying the fraction of time it is on.',
    },
    {
      term: 'Duty cycle',
      def: 'The fraction of a PWM period for which the output is high, as a percentage. The average voltage is duty × high level.',
    },
    {
      term: 'Modulation',
      def: 'Varying a property of a signal (pulse width, amplitude, frequency, phase) so that it carries information.',
    },
    {
      term: 'Breadboard',
      def: 'A solderless prototyping board whose holes are joined internally in columns of five, with long rails for power.',
    },
    {
      term: 'Schematic',
      def: 'A diagram showing which component terminals are electrically connected, using standard symbols. It does not show physical layout.',
    },
    {
      term: 'Linear regulator',
      def: 'A regulator that holds its output by dropping the excess voltage across a series transistor, dissipating (Vin − Vout) × I as heat.',
    },
    {
      term: 'LDO',
      def: 'Low-dropout regulator: a linear regulator that works with a small difference between input and output voltage.',
    },
    {
      term: 'Dropout voltage',
      def: 'The minimum input-to-output voltage difference at which a linear regulator can still regulate.',
    },
    {
      term: 'Switching regulator',
      def: 'A regulator that transfers energy in switched packets through an inductor. Efficient (typically 85–95 %) but noisier than a linear one. A buck steps down; a boost steps up.',
    },
    {
      term: 'Thermal resistance',
      def: "θJA, in °C per watt: how much a part's internal temperature rises above ambient for each watt it dissipates.",
    },
    {
      term: 'Brown-out',
      def: "A temporary fall of the supply voltage below a chip's minimum operating voltage. A brown-out detector holds the chip in reset when this happens.",
    },
    {
      term: 'Short circuit',
      def: 'An unintended low-resistance connection, most seriously between a supply rail and ground.',
    },
    {
      term: 'Open circuit',
      def: 'A break in a path that should be connected. No current flows, and the full available voltage appears across the break.',
    },
    {
      term: 'Common ground',
      def: 'A ground connection shared between boards or supplies so that their signal voltages have the same reference and currents have a return path.',
    },
    {
      term: 'Ground loop',
      def: 'A closed loop formed by more than one ground path between pieces of equipment, in which induced or circulating current adds noise to signals.',
    },
    {
      term: 'Star ground',
      def: 'A grounding arrangement in which separate return paths meet at a single point, so that heavy currents do not flow through the ground wiring used by sensitive signals.',
    },
    {
      term: 'Multimeter',
      def: 'An instrument that measures voltage (in parallel), current (in series), resistance and continuity (circuit unpowered).',
    },
    {
      term: 'Continuity',
      def: 'A multimeter mode that beeps when the resistance between the probes is very low. Used, with power off, to check connections and find shorts.',
    },
  ],
  troubleshooting: [
    {
      symptom: 'Board resets when Wi-Fi starts or a motor, servo or relay switches',
      area: 'Power',
      causes:
        'The supply voltage dips below the brown-out threshold during the current peak. Usual sources: a thin or long USB cable, a weak port or unpowered hub, too little bulk capacitance near the module, a regulator in dropout, or a motor sharing the logic supply.',
      fix: 'Measure the rail at the module while the load switches. Use a short, thick cable and a supply rated for the peak current. Add bulk capacitance (tens to hundreds of µF) close to the module. Give motors and servos their own supply with grounds joined at one point.',
    },
    {
      symptom: 'LED does not light',
      area: 'LED',
      causes:
        'Reversed LED (full supply across the LED, 0 V across the resistor); no supply at the circuit (0 V across both); resistor far too large; LED forward voltage close to or above the supply; firmware driving the opposite polarity to the wiring (active-low LED).',
      fix: 'Measure across the LED and across the resistor and use the table in the lesson on faults. Reverse the LED, restore the supply or ground path, or recalculate the resistor.',
    },
    {
      symptom: 'LED is very bright, the pin voltage is pulled below 3.3 V, or the LED or pin fails after a while',
      area: 'LED',
      causes:
        'No current-limiting resistor, or the resistor is shorted because both of its leads are in the same breadboard strip.',
      fix: 'Remove power. Fit a series resistor R = (Vsupply − Vf) / I, with its two leads in different strips. Check the pin still works afterwards.',
    },
    {
      symptom: 'Button input reads random values or changes when a hand comes near',
      area: 'GPIO',
      causes:
        'Floating input: no pull-up or pull-down, the internal pull not enabled, or the pin has no internal pull resistors (for example GPIO34–39 on the original ESP32).',
      fix: 'Add an external 10 kΩ pull-up or pull-down, or enable the internal one where it exists. Confirm with a meter that the released level is solidly at a rail.',
    },
    {
      symptom: 'Button input never changes',
      area: 'GPIO',
      causes:
        'Tactile button rotated so that its internally joined legs bridge the strips (always pressed), or the button is not actually in the path (never pressed); pull resistor connected to the same rail as the switch.',
      fix: 'With power off, find the switching pair of legs with the continuity range. Check that the resistor goes to one rail and the switch to the other.',
    },
    {
      symptom: 'One button press is registered several times',
      area: 'GPIO',
      causes: 'Contact bounce: the contacts open and close several times within a few milliseconds.',
      fix: 'Debounce in software (ignore edges for 10–20 ms or require several agreeing samples), or add an RC filter and use an input with hysteresis.',
    },
    {
      symptom: 'Two boards cannot communicate although each works alone',
      area: 'Grounding',
      causes:
        'No common ground between them, so the receiver has no reference for the signal; or TX and RX are not crossed; or the logic voltages are incompatible.',
      fix: 'Connect the grounds. Then check TX-to-RX wiring and compare VOH and VIH from the datasheets.',
    },
    {
      symptom: 'MOSFET or transistor gets hot and the load runs weakly',
      area: 'Switching',
      causes:
        'The transistor is only partly on. For a MOSFET: RDS(on) is not specified at the available gate voltage (the part is "logic level" for 5 V, not 3.3 V). For a BJT: too little base current to saturate.',
      fix: 'Choose a MOSFET with RDS(on) specified at VGS = 2.5 V or lower, or drive the gate from a higher voltage. For a BJT, reduce the base resistor so that IB is IC / 10 to IC / 20, within the pin limit.',
    },
    {
      symptom: 'Load switches on by itself during reset, boot or programming',
      area: 'Switching',
      causes: 'The MOSFET gate (or transistor base) floats while the microcontroller pin is high-impedance.',
      fix: 'Fit an external pull-down (10–100 kΩ) from gate to source so the default state is off. Avoid strapping pins for this purpose.',
    },
    {
      symptom: 'Transistor or microcontroller dies, or the board resets, when a relay or motor switches off',
      area: 'Switching',
      causes: 'Inductive kick with no flyback diode, a diode fitted the wrong way round, or a diode too slow for PWM.',
      fix: 'Fit a diode across the coil with its cathode to the positive supply. For PWM use a Schottky or fast-recovery diode rated for the load current.',
    },
    {
      symptom: 'Regulator is too hot to touch',
      area: 'Power',
      causes:
        'Linear regulator dissipating (Vin − Vout) × I: input voltage too high for the current drawn, or a short or overload on the output.',
      fix: 'Calculate the dissipation and the temperature rise from θJA. Lower the input voltage, reduce the load, add copper or a heatsink, or change to a switching regulator. If the output voltage is low as well, look for a short.',
    },
    {
      symptom: 'The 3.3 V rail measures low (for example 2.9 V) on battery power',
      area: 'Power',
      causes:
        'The regulator is in dropout: the battery voltage is less than the output voltage plus the dropout voltage.',
      fix: 'Use a regulator with a lower dropout at your load current, or a buck-boost converter. Check the regulator on the development board before assuming it suits a lithium cell.',
    },
    {
      symptom: 'Supply rail collapses to near 0 V; USB port disconnects; something gets hot',
      area: 'Power',
      causes:
        'Short circuit between supply and ground: a jumper in the wrong row, a solder bridge, a polarised capacitor or IC fitted backwards, or two outputs fighting.',
      fix: 'Disconnect power immediately. Measure resistance from rail to ground with power off, then disconnect sections one at a time (half-splitting) until the resistance rises.',
    },
    {
      symptom: 'Electrolytic capacitor is hot, bulging or has vented',
      area: 'Components',
      causes: 'Fitted with reversed polarity, or operated above its rated voltage.',
      fix: 'Disconnect power and replace the part; do not reuse it. The stripe marks the negative lead on aluminium electrolytics. Use a voltage rating with margin above the highest voltage present.',
    },
    {
      symptom: 'Part of the breadboard has no power',
      area: 'Breadboard',
      causes: "The power rails are split in the middle of the board, or the two sides' rails have not been joined.",
      fix: 'Check continuity along the rail. Bridge the gap with a jumper and link the rails on both sides.',
    },
    {
      symptom: 'Circuit works only when the board or a wire is pressed or held',
      area: 'Breadboard',
      causes:
        'Intermittent contact: worn breadboard clips, thin component leads, a broken jumper wire, or a part not pushed fully home.',
      fix: 'Move the part to fresh holes, replace the jumper, and check with the continuity range while flexing the wire. For anything lasting, solder it.',
    },
    {
      symptom: 'ADC readings are noisy, varying by tens of millivolts',
      area: 'ADC',
      causes:
        'Noise coupled from the radio, digital switching or the supply; a high-impedance source with no capacitor at the pin; a reference derived from a noisy rail.',
      fix: 'Add 100 nF from the ADC pin to ground, close to the pin. Average several samples. Keep analog wires short and away from switching signals. Use the calibration functions provided by the vendor SDK.',
    },
    {
      symptom: 'ADC readings are steady but wrong, or flatten near the ends of the range',
      area: 'ADC',
      causes:
        'Wrong reference value assumed in the conversion; input outside the range that the selected attenuation measures accurately; converter non-linearity near the rails; source impedance too high; divider resistor tolerance.',
      fix: 'Scale the signal into the middle of the recommended range for the chosen attenuation. Use the vendor calibration API instead of code × Vref / maximum. Add a capacitor at the pin. Calibrate against a multimeter at one or two points.',
    },
    {
      symptom: 'ADC returns errors or nonsense once Wi-Fi is enabled (original ESP32)',
      area: 'ADC',
      causes: 'The pin belongs to ADC2, which is also used by the Wi-Fi driver.',
      fix: 'Move the signal to an ADC1 pin. Check the ADC documentation for your specific chip, since this differs across the family.',
    },
    {
      symptom: 'Divider output is lower than calculated',
      area: 'Circuit',
      causes:
        'The load (an input resistance, another resistor, an ADC sampling) is in parallel with the lower resistor.',
      fix: 'Recalculate with the load included. Use lower divider resistances (at least ten times lower than the load), or buffer the output.',
    },
    {
      symptom: 'A 3.3 V part gets warm or fails after being connected to a 5 V module',
      area: 'Logic levels',
      causes:
        "A 5 V signal is driving a pin that is not 5 V tolerant; current flows through the pin's protection diode into the 3.3 V rail.",
      fix: 'Check the absolute maximum ratings. Add a divider (one-way signals), a MOSFET level shifter (open-drain buses) or a translator IC. Check whether the module can simply run from 3.3 V.',
    },
    {
      symptom: 'A 5 V device ignores or misreads signals from a 3.3 V microcontroller',
      area: 'Logic levels',
      causes: "The 5 V device's VIH (often 0.7 × VDD = 3.5 V) is above what a 3.3 V output can produce.",
      fix: 'Insert a 74AHCT or 74HCT buffer powered from 5 V, or a level translator. Do not rely on it working with one sample.',
    },
    {
      symptom: 'I2C bus gives occasional NACKs or corrupt data, worse with long wires or more devices',
      area: 'Bus',
      causes:
        'Pull-ups too weak for the bus capacitance (slow rising edges), or too many pull-ups in parallel (line cannot be pulled to a valid low), or no pull-ups at all.',
      fix: 'Compute the parallel value of all pull-ups on the bus. Keep it between the minimum (about 1 kΩ at 3.3 V) and the maximum set by rise time and capacitance. Shorten wires or lower the clock rate.',
    },
    {
      symptom: 'Sensor reading shifts whenever a motor or LED strip switches on',
      area: 'Grounding',
      causes:
        "The heavy load's return current shares a ground wire with the sensor, shifting the sensor's reference; or the supply sags and the ADC reference with it.",
      fix: 'Give the heavy load its own supply and return wires, joined to logic ground at a single point near the source. Measure the voltage between the two "grounds" while the load runs.',
    },
    {
      symptom: 'PWM-driven motor or coil whines audibly',
      area: 'PWM',
      causes: 'The PWM frequency is within the audible range, and the windings vibrate at it.',
      fix: 'Raise the PWM frequency to about 20 kHz or above, accepting the lower duty resolution, and make sure the flyback diode is a fast type.',
    },
    {
      symptom: 'Servo jitters or the board resets when the servo moves',
      area: 'Power',
      causes:
        "The servo is powered from the microcontroller board's regulator, which cannot supply its start-up current; or the grounds are not joined; or the timer resolution is too coarse.",
      fix: 'Power the servo from a separate supply sized for its stall current, with a bulk capacitor at the servo and grounds connected. Use a high-resolution timer setting at 50 Hz.',
    },
    {
      symptom: 'Multimeter reads 0 A, or the circuit stops working when the meter is inserted to measure current',
      area: 'Measurement',
      causes:
        "The meter's current-range fuse is blown, typically from measuring a voltage with the lead left in the current socket.",
      fix: 'Replace the fuse with the same type and rating. Return the red lead to the voltage socket immediately after every current measurement.',
    },
  ],
  refs: [
    {
      org: 'Espressif',
      title: 'ESP32 Series Datasheet',
      url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf',
      note: 'Absolute maximum ratings, DC characteristics, current consumption. Host could not be reached from the authoring environment; verify the link.',
    },
    {
      org: 'Espressif',
      title: 'ESP32 Hardware Design Guidelines',
      url: 'https://www.espressif.com/sites/default/files/documentation/esp32_hardware_design_guidelines_en.pdf',
      note: 'Power supply, decoupling, strapping pins. Host could not be reached from the authoring environment; verify the link.',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF GPIO documentation: ESP32 pin restrictions',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/gpio/esp32.inc',
      note: 'Strapping pins, input-only pins, ADC2 and Wi-Fi.',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF ADC oneshot driver',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/adc/adc_oneshot.rst',
      note: 'Attenuation, ADC2 arbitration with Wi-Fi.',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF LEDC (PWM) driver',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/ledc.rst',
      note: 'Frequency against duty resolution.',
    },
    {
      org: 'NXP',
      title: 'UM10204: I2C-bus specification and user manual',
      url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
      note: 'Open-drain bus electrical requirements and pull-up sizing.',
    },
    {
      org: 'NXP',
      title: 'AN10441: Level shifting techniques in I2C-bus design',
      url: 'https://www.nxp.com/docs/en/application-note/AN10441.pdf',
      note: 'The bidirectional MOSFET level shifter.',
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
      note: 'Standard values, formulas, conductor resistance.',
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
      note: 'Source impedance and reference effects; the principles are general.',
    },
    {
      org: 'USB-IF',
      title: 'USB 2.0 Specification',
      url: 'https://www.usb.org/document-library/usb-20-specification',
      note: 'Bus-power current limits (chapter 7).',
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
      note: 'A full university treatment of the circuit laws in the first lessons.',
    },
  ],
};
export default section;
