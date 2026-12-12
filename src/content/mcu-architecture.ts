// Microcontroller architecture: section module. Lessons are split across js/content/mcu-architecture/part-*.js.
import partA from './mcu-architecture/part-a.ts';
import partB from './mcu-architecture/part-b.ts';
import partC from './mcu-architecture/part-c.ts';
import partD from './mcu-architecture/part-d.ts';
import labs from './mcu-architecture/lab.ts';
import type { Section } from '../core/types.ts';

const section: Section = {
  id: 'mcu-architecture',
  title: 'Microcontroller Architecture',
  track: 'hardware',
  requires: ['electronics'],
  tagline:
    'We open the chip and look inside: CPU, memory, registers, clocks, interrupts and boot, down to the address and the bit.',
  intro: `A microcontroller is a small computer, and what makes it different from the computer on your desk is that you
can reach every part of it from C. That includes the CPU's registers, the memory map, the clock tree, and the hardware
that turns a store instruction into a voltage on a pin. In this section we open the package and look at each of those
parts in turn.

We start with what makes an MCU different from other processors, then follow a single instruction through the CPU.
From there we work outward: memory-mapped registers, memory types, GPIO, clocks, interrupts, timers, DMA and
converters, then how a chip boots and how the linker decides where everything lives. We finish with the two CPU
architectures used by this course's hardware, Arm Cortex-M and RISC-V.

Each lesson tells you what its topic is and what goes wrong without it, and ends with a problem that needs the idea
in a new setting. The interactive tools are models: they simplify, and each one says how. The C exercises run on
**Bench-MCU**, a fictional teaching target whose registers match no real chip. The habits you build there transfer to
real chips; the addresses don't.

A word on where the facts come from. Facts about the ESP32 and MSPM0L2228 come from vendor SDK sources, the TI
datasheet (SLASF94A) and technical reference manual (SLAU847), and Espressif's datasheets. Facts about the MAX78000
come from Analog Devices' SDK sources only: its datasheet could not be read when this course's facts were checked. So
where a MAX78000 number lives only in the datasheet, the text says so and tells you where to look. Nothing here was
measured on physical hardware.`,

  skills: [
    {
      id: 'mcu-sk-classify',
      name: 'Classify a part as MCU, MPU, SoC or module and say what the board must add',
      track: 'hardware',
    },
    {
      id: 'mcu-sk-trace-exec',
      name: 'Trace the fetch–decode–execute steps of a short program by hand',
      track: 'hardware',
    },
    {
      id: 'mcu-sk-register',
      name: 'Locate a peripheral register from a datasheet and say what a write to it does',
      track: 'hardware',
    },
    {
      id: 'mcu-sk-bitops',
      name: 'Change one field of a register without disturbing the other bits',
      track: 'programming',
    },
    {
      id: 'mcu-sk-memtype',
      name: 'Choose the right memory type for a piece of data and predict what survives reset and power loss',
      track: 'hardware',
    },
    {
      id: 'mcu-sk-gpio',
      name: 'Configure a GPIO pin through its mux, direction, pull and atomic set/clear registers',
      track: 'hardware',
    },
    {
      id: 'mcu-sk-clock',
      name: 'Trace a clock tree and compute a baud-rate or timing error from it',
      track: 'hardware',
    },
    {
      id: 'mcu-sk-irq',
      name: 'Explain what happens between an interrupt request and the first handler instruction on Cortex-M and RISC-V',
      track: 'hardware',
    },
    {
      id: 'mcu-sk-timer',
      name: 'Compute prescaler, reload and compare values for a timer period or PWM output',
      track: 'hardware',
    },
    { id: 'mcu-sk-wdt', name: 'Design a watchdog feeding strategy that detects a hung main loop', track: 'hardware' },
    { id: 'mcu-sk-dma-adc', name: 'Decide when DMA is warranted and budget an ADC sample time', track: 'hardware' },
    {
      id: 'mcu-sk-boot',
      name: "Describe a chip's boot path from reset to main and decode the start of a vector table",
      track: 'hardware',
    },
    {
      id: 'mcu-sk-linker',
      name: 'Read a linker script and map file to find where code and data live and how much memory is used',
      track: 'programming',
    },
    {
      id: 'mcu-sk-stack',
      name: 'Predict the effects of stack overflow and heap fragmentation on an MCU without an MMU',
      track: 'programming',
    },
    {
      id: 'mcu-sk-endian',
      name: 'Serialise and parse multi-byte values in a defined byte order',
      track: 'programming',
    },
    {
      id: 'mcu-sk-cortexm',
      name: 'Decode a Cortex-M exception stack frame to find where a fault occurred',
      track: 'hardware',
    },
    { id: 'mcu-sk-riscv', name: 'Read RISC-V trap CSRs to find the cause and location of a trap', track: 'hardware' },
    {
      id: 'mcu-sk-map-chip',
      name: 'Produce a one-page architecture summary of an unfamiliar microcontroller from its documentation',
      track: 'hardware',
    },
  ],

  lessons: [...partA, ...partB, ...partC, ...partD],
  labs,

  glossary: [
    {
      term: 'Microcontroller (MCU)',
      def: 'A whole small computer on one die: a CPU, program memory, RAM, clock sources and peripherals. Because everything is already inside, it can run with almost no external parts.',
    },
    {
      term: 'Microprocessor (MPU)',
      def: "A CPU that relies on external RAM and storage. It usually has an MMU and typically runs a full operating system. Don't confuse it with the memory protection unit, which shares the abbreviation.",
    },
    {
      term: 'System on chip (SoC)',
      def: 'A die that puts a CPU together with most of the rest of a system, often including a radio or an accelerator. It may still need external flash, as the original ESP32 does.',
    },
    {
      term: 'Module',
      def: 'A small pre-built PCB that carries an SoC together with the parts it needs (flash, crystal, antenna), sold as one component so you can drop it onto your own board. ESP32-WROOM is a module.',
    },
    {
      term: 'Program counter (PC)',
      def: 'The CPU register that holds the address of the next instruction to fetch. It is how the CPU keeps its place in your program.',
    },
    {
      term: 'Stack pointer (SP)',
      def: 'The CPU register that holds the address of the top of the stack. On Cortex-M it points at the last item pushed.',
    },
    {
      term: 'Link register (LR)',
      def: "Arm register r14. After a call it holds the return address, so the function knows where to go back to. Inside an exception handler it holds an EXC_RETURN code instead. RISC-V's equivalent is `ra`.",
    },
    {
      term: 'Load/store architecture',
      def: 'A CPU design in which arithmetic works only on registers. To touch memory you have to use an explicit load or store instruction; nothing else reaches it.',
    },
    {
      term: 'Pipeline',
      def: 'Overlapping the fetch, decode and execute stages of successive instructions, so that a new instruction can start every cycle while the earlier ones are still being worked on.',
    },
    {
      term: 'Memory-mapped I/O (MMIO)',
      def: 'Giving peripheral registers addresses in the same space as memory. Once that is done, ordinary loads and stores are all you need to control hardware.',
    },
    {
      term: 'Register (peripheral)',
      def: 'A group of flip-flops at a fixed address that controls a peripheral or reports its state.',
    },
    {
      term: 'Base address',
      def: "The address of a peripheral instance's first register. You find each individual register at base plus offset.",
    },
    {
      term: 'Write-1-to-clear (W1C)',
      def: 'A register bit that you clear by writing 1 to it; writing 0 has no effect. It is used for event flags, so that clearing one flag cannot disturb the others.',
    },
    {
      term: 'Reserved bit',
      def: 'A register bit with no documented function. When you write the register, either preserve the value you read from that bit or write the documented reset value.',
    },
    {
      term: 'volatile',
      def: 'A C type qualifier that tells the compiler it must perform every read and write of the object that appears in the source, in order. You need it for hardware registers and for data shared with interrupt handlers. It does not make operations atomic.',
    },
    {
      term: 'Read-modify-write',
      def: 'Updating part of a register or variable by loading it, changing the copy and storing it back. That is three separate steps, and an interrupt can land between them.',
    },
    {
      term: 'SRAM',
      def: 'Static RAM: fast memory you can write freely, which keeps its contents only while it is powered. It does survive a reset.',
    },
    {
      term: 'Flash memory',
      def: 'Non-volatile memory with two unequal operations: you erase it in blocks (to all 1s) and program it by clearing bits to 0. Each block can only be erased a limited number of times.',
    },
    {
      term: 'Mask ROM',
      def: 'Read-only memory whose contents are fixed when the chip is manufactured. It holds the first-stage boot code.',
    },
    {
      term: 'EEPROM',
      def: 'Electrically erasable non-volatile memory that can be erased a byte at a time and usually has higher endurance than program flash. It is used for small amounts of configuration data.',
    },
    {
      term: 'eFuse / OTP',
      def: 'One-time-programmable bits: you can change each one once and never change it back. They are used for keys, security configuration and lifecycle state.',
    },
    {
      term: 'Endurance',
      def: 'The number of program/erase cycles a flash or EEPROM block is guaranteed to withstand. You look it up as a datasheet parameter.',
    },
    {
      term: 'Wear levelling',
      def: 'Spreading erases across many blocks so that no single block reaches its endurance limit early.',
    },
    {
      term: 'Execute in place (XIP)',
      def: 'Running code directly from non-volatile memory, without copying it to RAM first.',
    },
    {
      term: 'Flash cache',
      def: "On chips with external flash, such as the ESP32, the flash cache is RAM that holds recently used flash pages. An MMU maps those pages into the CPU's address space.",
    },
    {
      term: 'Pin multiplexing',
      def: 'Choosing which internal signal (GPIO or a peripheral function) is connected to a package pin.',
    },
    {
      term: 'Alternate function',
      def: 'A peripheral signal that a pin can carry instead of plain GPIO. You choose it through the pin multiplexer.',
    },
    {
      term: 'Drive strength',
      def: "How much current an output pin's transistors can source or sink. It is often configurable. Higher strength gives you faster edges and also more noise.",
    },
    {
      term: 'Schmitt trigger',
      def: 'An input buffer with hysteresis, meaning it has separate rising and falling thresholds. Because of that gap, a slow or noisy edge produces a single clean transition.',
    },
    {
      term: 'Strapping pin',
      def: 'A pin the chip samples at reset to select a boot option. After that it becomes an ordinary pin.',
    },
    {
      term: 'RC oscillator',
      def: 'An on-chip clock source whose frequency is set by a resistor and a capacitor. It starts quickly and costs nothing, but it is accurate only to about a percent.',
    },
    {
      term: 'Crystal oscillator',
      def: "A clock source that uses a quartz crystal's mechanical resonance. It is accurate to tens of parts per million.",
    },
    {
      term: 'PLL',
      def: 'Phase-locked loop: a circuit that multiplies the frequency of a reference clock while preserving its fractional accuracy.',
    },
    {
      term: 'Clock tree',
      def: 'The network of sources, multiplexers, dividers and gates that carries clocks to the CPU and the peripherals.',
    },
    {
      term: 'Clock gating',
      def: 'Switching off the clock to a peripheral you are not using, to save power. A gated peripheral does not respond to register accesses.',
    },
    {
      term: 'Interrupt',
      def: 'A hardware request that makes the CPU suspend the code it is running, run a handler, and then resume.',
    },
    {
      term: 'Interrupt service routine (ISR)',
      def: 'The handler function that runs in response to an interrupt.',
    },
    {
      term: 'Vector table',
      def: 'An array of handler addresses indexed by exception number, which is how the CPU finds the right handler. On Cortex-M its first two entries are the initial stack pointer and the reset handler.',
    },
    {
      term: 'Pending',
      def: 'The state of an interrupt that has been requested but not yet serviced, either because it is masked or because a higher-priority handler is running.',
    },
    {
      term: 'Interrupt latency',
      def: 'The time from an interrupt request to the first instruction of its handler.',
    },
    {
      term: 'NVIC',
      def: 'Nested Vectored Interrupt Controller: the interrupt controller built into every Cortex-M core. It holds the enable, pending and priority state for each interrupt.',
    },
    {
      term: 'SysTick',
      def: 'A 24-bit timer that counts down, built into Cortex-M cores (optional on the smallest, ARMv6-M ones). It is normally used for the operating-system tick.',
    },
    {
      term: 'Prescaler',
      def: "A divider in front of a timer's counter. It lowers the frequency the counter counts at.",
    },
    {
      term: 'Auto-reload',
      def: 'The timer register that sets the count at which the counter restarts. Because it sets where the count ends, it also sets the timer period.',
    },
    {
      term: 'Input capture',
      def: 'A timer function that latches the counter value in hardware at the instant an edge arrives on a pin.',
    },
    {
      term: 'Output compare',
      def: 'A timer function that acts (sets a flag, changes a pin) when the counter equals a value you programmed. Hardware PWM is built on it.',
    },
    {
      term: 'Watchdog timer',
      def: 'A counter that resets the system unless your firmware restarts it regularly. Its purpose is to recover from hangs.',
    },
    {
      term: 'Windowed watchdog',
      def: 'A watchdog that also resets the system when it is fed too early, which catches runaway loops.',
    },
    {
      term: 'DMA',
      def: 'Direct memory access: a controller that copies data between peripherals and memory when a hardware trigger fires, without the CPU taking part.',
    },
    {
      term: 'SAR ADC',
      def: 'Successive-approximation analogue-to-digital converter. It samples the input on a capacitor, then finds the code by binary search, one bit per clock.',
    },
    {
      term: 'Sample time',
      def: 'How long an ADC connects its sampling capacitor to the input before it converts. It must be long enough for the capacitor to settle through the source resistance.',
    },
    {
      term: 'Bootloader',
      def: 'Code that runs before the application to select, load, verify or update it. The first stage is usually in ROM, and later stages are in flash.',
    },
    {
      term: 'Root of trust',
      def: 'The component that every later security check depends on and that cannot itself be changed. Typically it is mask ROM plus one-time-programmable configuration.',
    },
    {
      term: 'Reset vector',
      def: 'The address the CPU starts executing from after reset. On Cortex-M it is the second entry of the vector table.',
    },
    {
      term: 'Brown-out reset',
      def: 'A reset triggered when the supply voltage falls below a threshold. It stops the CPU from running at an unsafe voltage.',
    },
    {
      term: 'Linker script',
      def: 'The file that tells the linker which memory regions exist and which sections go into each one.',
    },
    { term: '.text', def: 'The section that contains machine code. It is stored in flash.' },
    {
      term: '.rodata',
      def: 'The section that contains constants and string literals. It is stored in flash and read in place.',
    },
    {
      term: '.data',
      def: 'The section that contains variables with non-zero initial values. The values are stored in flash, and startup code copies them to RAM.',
    },
    {
      term: '.bss',
      def: 'The section that contains variables that start at zero. It occupies RAM only, and startup code clears it.',
    },
    {
      term: 'LMA / VMA',
      def: "Load memory address (where a section's bytes are stored in the image) and virtual memory address (where the program expects to find them at run time). The two differ for `.data`.",
    },
    {
      term: 'Map file',
      def: 'A file the linker writes that lists the address and size of every section and symbol.',
    },
    {
      term: 'Stack frame',
      def: 'The region of stack that belongs to one function call: its saved registers, return address and local variables.',
    },
    {
      term: 'Heap',
      def: 'A region of RAM from which blocks are allocated and freed at run time with `malloc` and `free`.',
    },
    {
      term: 'Fragmentation',
      def: 'What happens when free heap memory is split into pieces that are each too small to satisfy a request, even though their total would be enough.',
    },
    {
      term: 'Endianness',
      def: 'The order in which the bytes of a multi-byte value are stored: least significant first (little-endian) or most significant first (big-endian).',
    },
    {
      term: 'Thumb',
      def: 'The compact instruction encoding that all Cortex-M processors use: 16-bit instructions mixed with 32-bit ones (Thumb-2).',
    },
    {
      term: 'MSP / PSP',
      def: 'The main and process stack pointers of a Cortex-M. Handlers always use MSP, and an RTOS runs its tasks on PSP.',
    },
    {
      term: 'EXC_RETURN',
      def: 'A special value the CPU places in LR on Cortex-M exception entry. It encodes which stack holds the saved frame and which mode to return to.',
    },
    {
      term: 'HardFault',
      def: 'The Cortex-M exception taken for any fault that has no enabled specific handler. On ARMv6-M it is the only fault exception.',
    },
    {
      term: 'MPU (memory protection unit)',
      def: 'Hardware that enforces access permissions on a few address regions. Unlike an MMU, it does not translate addresses.',
    },
    {
      term: 'VTOR',
      def: 'Vector Table Offset Register: it holds the base address of the active Cortex-M vector table.',
    },
    {
      term: 'CSR',
      def: 'Control and status register: RISC-V processor state that you reach with dedicated instructions instead of memory addresses.',
    },
    {
      term: 'mepc / mcause / mtvec',
      def: 'RISC-V machine-mode CSRs. In that order, they hold the interrupted PC, the reason for a trap, and the trap handler address.',
    },
    {
      term: 'Trap',
      def: 'The RISC-V term for any transfer of control to a handler. It covers both interrupts and exceptions.',
    },
    {
      term: 'PLIC / CLINT',
      def: 'Common RISC-V interrupt hardware. The PLIC is the platform-level interrupt controller, for peripheral interrupts. The CLINT is the core-local interruptor, for timer and software interrupts.',
    },
  ],

  troubleshooting: [
    {
      symptom: 'You write to a peripheral register, nothing happens, and it reads back zero',
      area: 'Clocks',
      causes:
        "Most often the peripheral isn't running at all: its clock gate is closed, it is held in reset, or (MSPM0) its power enable has not been set. Less often, the address is wrong or the register is write-only.",
      fix: 'Enable clock and power for the peripheral before you access it in any other way. Then check the access type of the register, and confirm the address against the device header.',
    },
    {
      symptom: "A peripheral is configured and reports activity, but its pin doesn't move",
      area: 'GPIO',
      causes:
        "The peripheral is working but its signal never reaches the pad. Either the pin's function select still routes plain GPIO (or nothing) to the pad, or the pin is input-only, or the module uses it internally.",
      fix: 'Set the alternate function or matrix routing for the pin. Check the pin table for restrictions (for example ESP32 GPIO34 to 39 and GPIO6 to 11).',
    },
    {
      symptom: 'Setting one GPIO pin changes other pins on the same port',
      area: 'Registers',
      causes:
        'Either you assigned the whole register where you meant a bit operation, or a read-modify-write on the output register was interrupted by a handler that changes the same port.',
      fix: "Use `|=` / `&= ~` when you own the register. Whenever interrupts or other tasks share the port, use the port's set/clear/toggle registers instead.",
    },
    {
      symptom: 'Interrupt handler runs continuously and the main loop is starved',
      area: 'Interrupts',
      causes:
        "The flag that raised the request is still set when the handler returns, so the request never goes away. Either the handler doesn't clear it, or it clears it the wrong way (writing 0 to a write-1-to-clear bit, or clearing the wrong register).",
      fix: "Clear the peripheral's flag the way its register table specifies, early in the handler. Then check in the debugger that the flag reads 0 afterwards.",
    },
    {
      symptom: 'Interrupt handler never runs',
      area: 'Interrupts',
      causes:
        "A request has to pass through a chain of switches, and one link in that chain is open: the peripheral interrupt enable, the controller enable, the global mask, or the priority. Or the vector table entry doesn't point at your function (wrong handler name, or the wrong vector table is active after a bootloader).",
      fix: "Walk the chain in order with the debugger. Check the handler's address in the map file against the vector table contents, and check VTOR against the application's table.",
    },
    {
      symptom: 'A status event is occasionally lost',
      area: 'Registers',
      causes:
        'You used `|=` on a write-1-to-clear flag register. The read returns a 1 for every flag that is set at that moment, and writing those 1s back clears all of them, including flags you have not handled yet.',
      fix: 'Write only the mask of the flag you handled: `STATUS = FLAG;`.',
    },
    {
      symptom: 'A polling loop on a register or shared variable hangs only in optimised builds',
      area: 'C',
      causes:
        "The object isn't `volatile`, so the compiler read it once and hoisted the read out of the loop. The loop then keeps testing the same old value.",
      fix: "Access registers through `volatile` pointers, and declare variables shared with handlers `volatile`. Remember that this doesn't make multi-step updates safe.",
    },
    {
      symptom: 'UART output is garbage, or becomes garbage when warm or after a clock change',
      area: 'Clocks',
      causes:
        'The two ends disagree about the bit time. The baud divisor was computed for a different clock frequency, the divisor rounding is coarse, or an RC oscillator has drifted beyond the roughly ±2 % per side that a UART tolerates.',
      fix: 'Recompute the divisor from the actual peripheral clock, and measure a bit time with a scope or logic analyser. If two RC-clocked devices must talk, use a crystal or calibration.',
    },
    {
      symptom: 'Device resets every few seconds',
      area: 'Watchdog',
      causes:
        "The watchdog isn't being fed in time: a blocking call or a long flash operation exceeds the timeout, or the feed was never added. It could also be a brown-out.",
      fix: 'Read the reset-cause register at boot to tell a watchdog reset from a brown-out. Then find the long operation and bound it. Do not add feeds inside it to make the reset go away.',
    },
    {
      symptom: "Device hangs and the watchdog doesn't recover it",
      area: 'Watchdog',
      causes:
        'The watchdog is fed from a timer interrupt or from inside a busy-wait loop, so the feeding carries on while the application is stuck. Or the watchdog was never enabled, or a debug setting has frozen it.',
      fix: 'Feed from one place that proves a full pass of real work has happened. Confirm the watchdog is running in the release configuration by deliberately hanging the main loop.',
    },
    {
      symptom: 'Flash data reads back with more zero bits than you wrote',
      area: 'Memory',
      causes:
        'The location was programmed without being erased first. Programming can only clear bits, so what you read back is the AND of the old and new contents.',
      fix: 'Erase the page that contains the location before you program it, or use an append-only scheme that writes only to erased locations. Always verify by reading back.',
    },
    {
      symptom: 'Stored settings become corrupt after months in the field',
      area: 'Memory',
      causes:
        'Either frequent erases of one page have exceeded the flash endurance, or power was lost during an erase and there was only one copy of the data.',
      fix: 'Erase less often by appending records, rotate across at least two pages, add a checksum and a sequence number, and budget your cycles against the datasheet endurance.',
    },
    {
      symptom: 'Initialised global variables hold wrong values at start-up',
      area: 'Linker',
      causes:
        "Startup code isn't copying `.data` from flash to RAM. The usual reasons: its symbol names don't match the linker script, a custom reset handler skips the copy, or the image was linked with the wrong RAM base.",
      fix: "Compare the startup file's symbols with the linker script. In the map file, check that `.data` has both a RAM address and a flash load address.",
    },
    {
      symptom: 'Firmware faults immediately after reset, before main',
      area: 'Linker',
      causes:
        'The image was linked for different flash or RAM addresses than the chip or bootloader uses. One example is a 128 KB RAM region from another chip reused on an MSPM0L2228, which has 32 KB, so the initial stack pointer lands outside RAM. The base `0x2000_0000` is not the problem there, because that chip maps the same 32 KB at `0x2000_0000`, `0x2010_0000` and `0x2020_0000` with different error checking. Another example is an application linked at the start of flash but loaded after a bootloader.',
      fix: 'Decode the first two words of the image. The stack pointer must lie in real RAM (check base and length against the datasheet memory map), and the reset vector must lie inside the region the image is loaded to.',
    },
    {
      symptom: 'Application works after a bootloader jump until its first interrupt',
      area: 'Boot',
      causes:
        "The vector table base still points at the bootloader's table, so the first interrupt is sent to the wrong handler. Or the bootloader left its own interrupts enabled.",
      fix: "Before the jump, do four things in order: disable and clear interrupts, set VTOR to the application's table, load the application's initial stack pointer, then branch to its reset handler.",
    },
    {
      symptom: 'Global variables change with no code writing them',
      area: 'Memory',
      causes:
        'Something is writing past its own memory: a stack overflow into `.bss`/heap, a buffer overflow in a neighbouring variable, or a DMA transfer with a count larger than its buffer.',
      fix: 'Set a data watchpoint on the variable. Measure the stack high-water mark, check the map file for what sits next to the variable, and check DMA counts against buffer sizes.',
    },
    {
      symptom: '`malloc` returns NULL after days of operation',
      area: 'Memory',
      causes: 'Heap fragmentation or a slow leak.',
      fix: 'Log the free heap and the largest free block over time. Replace run-time allocation with static buffers or fixed-size pools.',
    },
    {
      symptom: 'Multi-byte values from a sensor or packet are wrong by large factors',
      area: 'C',
      causes:
        'The byte order is mismatched: the device sends big-endian and your code reads the bytes as a native little-endian integer, often through a pointer cast.',
      fix: "Build each value from its individual bytes with shifts, in the order the device's datasheet specifies.",
    },
    {
      symptom: 'Code that ran on a Cortex-M4 hard-faults on a Cortex-M0+',
      area: 'Architecture',
      causes:
        'One cause is an unaligned word access, which is always a HardFault on ARMv6-M. The other is stack use that grew because division and floating point became library calls, so the stack no longer fits.',
      fix: 'Find the faulting PC from the stacked frame. Replace pointer casts on packed data with byte-wise access, and measure stack use again.',
    },
    {
      symptom: 'ADC readings are low or depend on the previously sampled channel',
      area: 'ADC',
      causes:
        "The sample time is too short for the source impedance, so the sampling capacitor doesn't finish settling before the conversion starts.",
      fix: 'Lengthen the sample time, lower the source impedance, or add a capacitor at the pin.',
    },
    {
      symptom: 'ESP32 crashes when an interrupt fires during a flash write',
      area: 'Memory',
      causes:
        'The handler, or data it uses, is in cache-mapped flash, and that flash is unavailable while the cache is disabled.',
      fix: 'Place the handler and everything it touches in internal RAM (`IRAM_ATTR`, and RAM-resident data), as the ESP-IDF documentation describes.',
    },
    {
      symptom: 'RISC-V interrupt handler corrupts the interrupted code intermittently',
      area: 'Architecture',
      causes:
        "The handler is a plain C function. It doesn't save caller-saved registers, and it returns with `ret` instead of `mret`.",
      fix: "Use the compiler's interrupt attribute, or an assembly entry stub that saves and restores registers and ends with `mret`.",
    },
  ],

  refs: [
    {
      org: 'Arm',
      title:
        'Arm developer documentation: ARMv7-M Architecture Reference Manual, ARMv6-M Architecture Reference Manual, Cortex-M4 and Cortex-M0+ Devices Generic User Guides',
      url: 'https://developer.arm.com/documentation',
      note: 'Search the site for each title. The URL was not load-tested when this course was written.',
    },
    {
      org: 'Arm',
      title: 'CMSIS 6 (Cortex-M core headers)',
      url: 'https://github.com/ARM-software/CMSIS_6',
      note: 'Definitions of NVIC, SCB, SysTick and MPU registers.',
    },
    {
      org: 'RISC-V International',
      title: 'RISC-V ISA manual sources (unprivileged and privileged)',
      url: 'https://github.com/riscv/riscv-isa-manual',
    },
    {
      org: 'RISC-V International',
      title: 'RISC-V specifications',
      url: 'https://riscv.org/specifications/',
      note: 'Not load-tested when this course was written.',
    },
    {
      org: 'Espressif',
      title: 'ESP32 Technical Reference Manual',
      url: 'https://www.espressif.com/sites/default/files/documentation/esp32_technical_reference_manual_en.pdf',
      note: 'Register tables, clock tree, eFuse, IO MUX. URL loads (redirects to documentation.espressif.com); v5.9 was read.',
    },
    {
      org: 'Espressif',
      title: 'ESP32 Series Datasheet',
      url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf',
      note: 'Pin list, strapping pins, electrical characteristics (v5.3: section 5, Tables 5-1 and 5-3), ADC (section 4.9.1, Table 4-4). URL loads.',
    },
    {
      org: 'Espressif',
      title: 'ESP32-S3 Series Datasheet',
      url: 'https://www.espressif.com/sites/default/files/documentation/esp32-s3_datasheet_en.pdf',
      note: 'Names the core: Xtensa LX7 dual-core (v2.2).',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF v6.1 sources: ESP32 address map (soc.h)',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/components/soc/esp32/include/soc/soc.h',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF v6.1: GPIO restrictions on the original ESP32',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/gpio/esp32.inc',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF v6.1: partition tables',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/partition-tables.rst',
    },
    {
      org: 'Analog Devices',
      title: 'MSDK (Maxim Microcontrollers SDK)',
      url: 'https://github.com/analogdevicesinc/msdk',
      note: 'Device header, linker script, peripheral register headers for the MAX78000.',
    },
    {
      org: 'Analog Devices',
      title: 'MAX78000 device header',
      url: 'https://github.com/analogdevicesinc/msdk/blob/main/Libraries/CMSIS/Device/Maxim/MAX78000/Include/max78000.h',
    },
    {
      org: 'Analog Devices',
      title: 'MAX78000 linker script',
      url: 'https://github.com/analogdevicesinc/msdk/blob/main/Libraries/CMSIS/Device/Maxim/MAX78000/Source/GCC/max78000.ld',
    },
    {
      org: 'Analog Devices',
      title: 'MAX78000 oscillator definitions (system_max78000.h)',
      url: 'https://github.com/analogdevicesinc/msdk/blob/main/Libraries/CMSIS/Device/Maxim/MAX78000/Include/system_max78000.h',
    },
    {
      org: 'Analog Devices',
      title: 'MAX78000 Feather board documentation',
      url: 'https://github.com/analogdevicesinc/MaximAI_Documentation/blob/main/MAX78000_Feather/README.md',
    },
    { org: 'Texas Instruments', title: 'MSPM0 SDK', url: 'https://github.com/TexasInstruments/mspm0-sdk' },
    {
      org: 'Texas Instruments',
      title: 'MSPM0L222x device header',
      url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/source/ti/devices/msp/m0p/mspm0l222x.h',
    },
    {
      org: 'Texas Instruments',
      title: 'MSPM0L2228 linker command file',
      url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/source/ti/devices/msp/m0p/linker_files/ticlang/mspm0l2228.cmd',
    },
    { org: 'Texas Instruments', title: 'MSPM0L2228 product page', url: 'https://www.ti.com/product/MSPM0L2228' },
    {
      org: 'Texas Instruments',
      title: 'MSPM0L222x, MSPM0L122x Mixed-Signal Microcontrollers datasheet (SLASF94A)',
      url: 'https://www.ti.com/lit/ds/symlink/mspm0l2228.pdf',
      note: 'Features (p.1): 32 MHz, 1.62 V to 3.6 V. Table 8-4: memory map, including the three SRAM views and two flash banks. Sections 8.19 to 8.21: TRNG, AES, keystore.',
    },
    {
      org: 'Texas Instruments',
      title: 'MSPM0 L-Series 32MHz Microcontrollers Technical Reference Manual (SLAU847)',
      url: 'https://www.ti.com/lit/pdf/slau847',
      note: 'Sections 1.4.2 and 1.4.3: boot configuration, SWD security levels, static write protection, bootstrap loader.',
    },
    {
      org: 'Texas Instruments',
      title: 'LP-MSPM0L2228 LaunchPad',
      url: 'https://www.ti.com/tool/LP-MSPM0L2228',
      note: 'The purchasable board with an on-board XDS110.',
    },
    {
      org: 'MITRE',
      title: 'eCTF 2026 rules: the MSP-LITO-L2228 board',
      url: 'https://rules.ectf.mitre.org/2026/getting_started/mspm0l2228.html',
      note: 'The 2026 competition board; custom, not sold.',
    },
    {
      org: 'MITRE',
      title: 'eCTF 2026 rules: detailed specifications (flash layout)',
      url: 'https://rules.ectf.mitre.org/2026/specs/detailed_specs.html',
    },
    {
      org: 'MITRE',
      title: '2025 eCTF insecure example: decoder linker script (MAX78000)',
      url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example/blob/master/decoder/firmware.ld',
    },
    {
      org: 'MITRE',
      title: '2026 eCTF insecure example: firmware linker script (MSPM0L2228)',
      url: 'https://github.com/ectfmitre/2026-ectf-insecure-example/blob/release/firmware/firmware.ld',
    },
  ],
};
export default section;
