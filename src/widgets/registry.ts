import { loading } from '../core/ui.ts';
import type { Mount, WidgetContext } from './types.ts';

/** How a tool is listed on the workbench and titled in a lesson. */
export interface WidgetMeta {
  title: string;
  group: string;
  desc: string;
}
// Every interactive tool in the app. Each entry lazy-loads js/widgets/<file>.js, whose default export is
//   mount(el, props, ctx)   where ctx = { complete(), isDone(), key }
// Call ctx.complete() when the learner solves the widget's challenge; it feeds the skills matrix.
export const WIDGETS = {
  // Electronics
  'ohms-law': {
    title: "Ohm's law explorer",
    group: 'Electronics',
    desc: 'Change voltage or resistance and see current and power, with the circuit drawn.',
  },
  'resistor-code': {
    title: 'Resistor colour code',
    group: 'Electronics',
    desc: 'Read and write colour bands, and quiz yourself on values.',
  },
  'series-parallel': {
    title: 'Series and parallel networks',
    group: 'Electronics',
    desc: 'Combine resistors and see the equivalent resistance, currents and drops.',
  },
  'voltage-divider': {
    title: 'Voltage divider',
    group: 'Electronics',
    desc: 'Design dividers, including what a load and an ADC input do to them.',
  },
  'rc-circuit': {
    title: 'RC charging and debounce',
    group: 'Electronics',
    desc: 'Watch a capacitor charge, and filter a bouncing switch.',
  },
  'led-resistor': {
    title: 'LED current limiting',
    group: 'Electronics',
    desc: 'Choose an LED series resistor and check the pin current.',
  },
  'transistor-switch': {
    title: 'Transistor and MOSFET switch',
    group: 'Electronics',
    desc: 'Drive a load from a GPIO with a BJT or MOSFET, flyback diode included.',
  },
  breadboard: {
    title: 'Virtual breadboard',
    group: 'Electronics',
    desc: 'Place parts, wire them to MCU pins and see the circuit solved live.',
  },
  'circuit-debug': {
    title: 'Circuit troubleshooting',
    group: 'Electronics',
    desc: 'Find the fault in a broken circuit with virtual meter probes.',
  },
  'gpio-electrical': {
    title: 'GPIO electrical behaviour',
    group: 'Electronics',
    desc: 'Push-pull, open-drain, pull-ups and logic thresholds on one pin.',
  },
  'pwm-lab': {
    title: 'PWM explorer',
    group: 'Electronics',
    desc: 'Duty cycle, frequency and the resolution trade-off of a PWM timer.',
  },
  'adc-lab': {
    title: 'ADC sampling and quantisation',
    group: 'Electronics',
    desc: 'Quantisation, codes and aliasing in analog-to-digital conversion.',
  },
  'signal-lab': {
    title: 'Analog and digital signals',
    group: 'Electronics',
    desc: 'How a digital input reads a noisy analog voltage, with and without hysteresis.',
  },
  // Architecture
  'mcu-block-diagram': {
    title: 'Microcontroller block diagram',
    group: 'Architecture',
    desc: 'Explore the blocks inside a microcontroller and trace operations through them.',
  },
  'memory-map': {
    title: 'Memory map explorer',
    group: 'Architecture',
    desc: 'Where code, data, stack and peripherals live, for four real platforms.',
  },
  'cpu-stepper': {
    title: 'CPU fetch–decode–execute stepper',
    group: 'Architecture',
    desc: 'Step a tiny CPU through fetch, decode and execute.',
  },
  'interrupt-flow': {
    title: 'Interrupt execution',
    group: 'Architecture',
    desc: 'What the hardware does on an interrupt, on Cortex-M and RISC-V.',
  },
  'stack-heap': {
    title: 'Stack, heap and static memory',
    group: 'Architecture',
    desc: 'Watch stack frames, the heap and static data change as a program runs.',
  },
  endianness: {
    title: 'Endianness explorer',
    group: 'Architecture',
    desc: 'Lay out values in memory byte by byte, little- and big-endian.',
  },
  'boot-sequence': {
    title: 'Boot sequence',
    group: 'Architecture',
    desc: 'Follow reset to main, stage by stage, for each platform.',
  },
  'timer-lab': {
    title: 'Timers, prescalers and watchdog',
    group: 'Architecture',
    desc: 'Configure timer prescalers and periods, and see why a watchdog fires.',
  },
  'register-bits': {
    title: 'Register bit manipulation',
    group: 'Architecture',
    desc: 'Set, clear and extract register fields with C expressions.',
  },
  // Real-time
  'rtos-scheduler': {
    title: 'RTOS scheduler',
    group: 'Real-time',
    desc: 'Run tasks on a scheduler timeline: preemption, inversion, deadlock.',
  },
  'race-condition': {
    title: 'Race condition stepper',
    group: 'Real-time',
    desc: 'Interleave two tasks by hand to lose an update, then fix it.',
  },
  // Firmware
  'c-lab': {
    title: 'Embedded C lab (interpreter)',
    group: 'Firmware',
    desc: 'Write and run C on a simulated microcontroller with registers and memory views.',
  },
  'struct-layout': {
    title: 'Struct layout and alignment',
    group: 'Firmware',
    desc: 'See struct padding, offsets and size on a 32-bit target.',
  },
  'state-machine': {
    title: 'State machine designer',
    group: 'Firmware',
    desc: 'Step through firmware state machines and the C behind them.',
  },
  // Protocols
  'uart-terminal': {
    title: 'UART terminal and frame view',
    group: 'Protocols',
    desc: 'Talk to a simulated device and see every frame on the wire.',
  },
  'i2c-visualizer': {
    title: 'I2C transaction visualiser',
    group: 'Protocols',
    desc: 'Start, address, ACK and data on SDA and SCL, plus common faults.',
  },
  'spi-analyzer': {
    title: 'SPI transaction analyser',
    group: 'Protocols',
    desc: 'SPI transactions in all four modes, and what a mode mismatch does.',
  },
  'can-arbitration': {
    title: 'CAN bus arbitration',
    group: 'Protocols',
    desc: 'Watch CAN nodes arbitrate bit by bit on a shared bus.',
  },
  'packet-explorer': {
    title: 'Packet structure and CRC',
    group: 'Protocols',
    desc: 'Build frames, corrupt them, and see which checks catch it.',
  },
  'logic-analyzer': {
    title: 'Logic analyser',
    group: 'Protocols',
    desc: 'Measure and decode captured UART, I2C and SPI traffic.',
  },
  'protocol-debug': {
    title: 'Communication troubleshooting',
    group: 'Protocols',
    desc: 'Diagnose a broken bus from symptoms and the evidence you request.',
  },
  // Debugging and reverse engineering
  'debug-session': {
    title: 'GDB and OpenOCD session',
    group: 'Debugging',
    desc: 'A GDB and OpenOCD session against a simulated Cortex-M target.',
  },
  'firmware-inspector': {
    title: 'Firmware image inspector',
    group: 'Debugging',
    desc: 'Hex, strings, vector table, entropy and ELF views of firmware images.',
  },
  'disasm-lab': {
    title: 'Disassembly reading',
    group: 'Debugging',
    desc: 'Read annotated Thumb and RISC-V disassembly and say what it does.',
  },
  // Security
  'stack-smash': {
    title: 'Stack buffer overflow',
    group: 'Security',
    desc: 'See a buffer overflow reach a neighbouring variable, then stop it.',
  },
  'integer-overflow': {
    title: 'Integer overflow',
    group: 'Security',
    desc: 'Fixed-width arithmetic and the length checks that wrap.',
  },
  'timing-attack': {
    title: 'Timing side channel',
    group: 'Security',
    desc: 'Measure an early-exit comparison, then make it constant-time.',
  },
  'glitch-sim': {
    title: 'Fault injection',
    group: 'Security',
    desc: 'A model of fault injection against a boot check, and its defences.',
  },
  'secure-boot-chain': {
    title: 'Secure boot chain of trust',
    group: 'Security',
    desc: 'Tamper with boot stages and see where verification stops.',
  },
  'replay-attack': {
    title: 'Replay attack and nonces',
    group: 'Security',
    desc: 'Record and resend a message, then add freshness.',
  },
  'crypto-lab': {
    title: 'Hashes, MACs and signatures',
    group: 'Security',
    desc: 'Hashes, MACs, signatures and authenticated encryption, for real.',
  },
  'threat-model': {
    title: 'Threat model worksheet',
    group: 'Security',
    desc: 'A worksheet for assets, adversaries, entry points and mitigations.',
  },
  'vuln-device': {
    title: 'Vulnerable device console',
    group: 'Security',
    desc: 'Review intentionally weak simulated devices and write the fix.',
  },
  'platform-compare': {
    title: 'Platform comparison lab',
    group: 'Competition',
    desc: 'Compare ESP32, MAX78000 and MSPM0L2228 side by side, with sources.',
  },
} satisfies Record<string, WidgetMeta>;
/** The name of a tool: a key of WIDGETS and the file name of its module in this folder. */
export type WidgetName = keyof typeof WIDGETS;
/** Narrows a name that comes from a route or from content to a known tool. */
export const isWidgetName = (name: string): name is WidgetName => Object.hasOwn(WIDGETS, name);

/** What a widget file exports. */
interface WidgetModule {
  default: Mount;
}
const cache: Partial<Record<WidgetName, WidgetModule>> = {};
// Interacting with a tool must never move the page. Tools redraw themselves on a click or key press, and a redraw
// (or moving focus to the redrawn control) makes some browsers scroll the window. Remember where the page was
// when the interaction started and put it back if the tool, not the reader, moved it.
function holdScroll(el: HTMLElement): void {
  if (el.dataset.holdScroll) return;
  el.dataset.holdScroll = '1';
  const guard = () => {
    const x = window.scrollX,
      y = window.scrollY,
      at = location.hash;
    const restore = () => {
      if (location.hash === at && el.isConnected && (window.scrollY !== y || window.scrollX !== x))
        window.scrollTo(x, y);
    };
    queueMicrotask(restore);
    requestAnimationFrame(restore);
  };
  el.addEventListener('click', guard, true);
  el.addEventListener(
    'keydown',
    (e) => {
      const target = e.target as Element | null;
      if ((e.key === 'Enter' || e.key === ' ') && !target?.closest?.('input, textarea, select, [contenteditable]'))
        guard();
    },
    true,
  );
}

export async function mountWidget(
  el: HTMLElement,
  name: string,
  props: Record<string, unknown> = {},
  ctx: Partial<WidgetContext> = {},
): Promise<void> {
  holdScroll(el);
  if (!isWidgetName(name)) {
    el.textContent = `Unknown tool "${name}".`;
    return;
  }
  const meta = WIDGETS[name];
  const wait = !cache[name] ? loading(`Loading ${meta.title}…`) : null;
  if (wait) el.append(wait);
  try {
    // The module's shape is the contract in ./types.ts; a dynamic import cannot be checked against it.
    const mod = cache[name] || (cache[name] = (await import(`./${name}.ts`)) as WidgetModule);
    wait?.remove();
    mod.default(el, props, { complete() {}, isDone: () => false, key: '', ...ctx });
  } catch (e) {
    wait?.remove();
    el.classList.add('widget-missing');
    el.textContent = `The “${meta.title}” tool failed to load: ${e instanceof Error ? e.message : String(e)}`;
    console.error(name, e);
  }
}
