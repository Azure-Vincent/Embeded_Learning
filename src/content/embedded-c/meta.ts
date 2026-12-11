// Embedded C: section intro, skills, glossary, troubleshooting and references.

import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';

export const intro = `Knowing Python, JavaScript or Java does not mean knowing C on a microcontroller. The syntax looks familiar, but the
model underneath is different: a variable is a fixed number of bytes at an address, arithmetic happens at fixed widths,
nothing checks an array index, and the "objects" you manipulate most are hardware registers that change on their own.

This section teaches C **as it meets the machine**. Each lesson starts from something that goes wrong in real firmware,
explains the rule behind it, and then has you predict, run, write, extend and debug code in the C lab. The lab runs your
code on **Bench-MCU**, a fictional simulated 32-bit microcontroller with byte-accurate memory, so that an out-of-bounds
write really corrupts its neighbour and a missing status poll really loses a UART byte. Its registers match no real chip:
the habits transfer, the addresses do not.

Code examples are labelled with how they were checked. \`host-tested\` examples were compiled with
\`gcc -Wall -Wextra -std=c11\` and run on a Linux PC; lab exercises run in the simulator. Nothing in this section was run
on physical hardware, so where real-chip behaviour is described you are told what you should see and how to check it.

State machines, hardware abstraction layers, build systems and linker scripts are covered in the firmware engineering
section. The memory-safety bugs introduced here are attacked and defended in the security section.`;

const P = 'programming';
export const skills: Skill[] = [
  { id: 'ec-fixed-width', name: 'Choose fixed-width integer types for registers, protocol fields and sizes', track: P },
  {
    id: 'ec-predict-conversions',
    name: 'Predict the result of mixed-width and mixed-sign integer expressions',
    track: P,
  },
  {
    id: 'ec-split-header-source',
    name: 'Split a module into a header and a source file and read compiler versus linker errors',
    track: P,
  },
  {
    id: 'ec-pointers-read-write',
    name: 'Read and write memory through typed pointers, including const and double pointers',
    track: P,
  },
  { id: 'ec-out-params', name: 'Return results through validated out parameters', track: P },
  {
    id: 'ec-pointer-arith',
    name: 'Walk a buffer with pointer arithmetic and convert between pointers and indices',
    track: P,
  },
  { id: 'ec-bounds', name: 'Find and fix off-by-one and sizeof-of-pointer bugs in buffer code', track: P },
  {
    id: 'ec-bitwise-ops',
    name: 'Apply AND, OR, XOR, NOT and shifts without signedness or precedence errors',
    track: P,
  },
  { id: 'ec-hex-fluency', name: 'Convert between hexadecimal values and bit positions by inspection', track: P },
  { id: 'ec-reg-bits', name: 'Set, clear, toggle and test register bits without disturbing other bits', track: P },
  { id: 'ec-reg-fields', name: 'Read and update a multi-bit register field with mask and shift', track: P },
  { id: 'ec-reg-w1c', name: 'Pick the correct write idiom for RW, write-1-to-clear and set/clear registers', track: P },
  { id: 'ec-struct-layout', name: 'Work out field offsets, padding and size of a struct', track: P },
  {
    id: 'ec-struct-overlay',
    name: 'Describe a peripheral with a register struct and access it through a base pointer',
    track: P,
  },
  { id: 'ec-byte-order', name: 'Decode and encode multi-byte values independent of CPU byte order', track: P },
  {
    id: 'ec-volatile',
    name: 'Decide where volatile is required and explain what the optimiser does without it',
    track: P,
  },
  { id: 'ec-const-placement', name: 'Use const to place data in flash and to state read-only interfaces', track: P },
  {
    id: 'ec-storage-duration',
    name: 'Choose static, automatic or pooled storage for a buffer and justify it',
    track: P,
  },
  { id: 'ec-pool-allocator', name: 'Implement a fixed-block pool allocator with validated free', track: P },
  { id: 'ec-isr-shared-data', name: 'Protect data shared between an interrupt handler and the main program', track: P },
  {
    id: 'ec-ring-buffer',
    name: 'Implement a single-producer single-consumer ring buffer for ISR-to-main data',
    track: P,
  },
  {
    id: 'ec-alignment-padding',
    name: 'Reorder struct fields to remove padding and recognise unaligned-access hazards',
    track: P,
  },
  { id: 'ec-serialize', name: 'Serialise and parse a wire format byte by byte', track: P },
  { id: 'ec-bounded-copy', name: 'Write bounded, terminated string and buffer copies', track: P },
  {
    id: 'ec-validate-lengths',
    name: 'Validate externally supplied lengths with wrap-proof arithmetic',
    track: 'security',
  },
  { id: 'ec-gpio-driver', name: 'Write a register-level GPIO driver from a register table', track: P },
  { id: 'ec-uart-driver', name: 'Write a polled UART driver that honours the status handshake', track: P },
  {
    id: 'ec-port-driver',
    name: 'List what a driver needs when ported to a real chip: clocks, pin mux, vendor headers',
    track: 'hardware',
  },
];

export const glossary: GlossaryTerm[] = [
  {
    term: 'Translation unit',
    def: 'One `.c` file after the preprocessor has pasted in all its `#include`s and expanded its macros. The compiler processes one translation unit at a time and knows nothing about the others.',
  },
  {
    term: 'Declaration',
    def: 'A statement that introduces a name and its type (`void uart_putc(char c);`, `extern int count;`) without creating the function body or the storage. Headers contain declarations.',
  },
  {
    term: 'Definition',
    def: 'The declaration that actually creates the thing: a function with its body, or a variable with its storage. Each must exist exactly once in the whole program.',
  },
  {
    term: 'Linker',
    def: 'The tool that combines object files, resolves each referenced symbol to the address of its definition, and places code and data at the addresses given by the linker script. "undefined reference" and "multiple definition" are linker errors.',
  },
  {
    term: 'Include guard',
    def: 'The `#ifndef NAME_H` / `#define NAME_H` / `#endif` wrapper around a header that makes a second inclusion in the same translation unit expand to nothing.',
  },
  {
    term: 'Preprocessor',
    def: 'The first translation stage. It performs text substitution only: `#include`, `#define`, `#if`. It knows nothing about C types or scopes.',
  },
  {
    term: 'Macro',
    def: 'A name defined with `#define` that the preprocessor replaces with text. Function-like macros substitute their arguments textually, so arguments and the whole body need parentheses, and an argument with side effects may be evaluated more than once.',
  },
  {
    term: 'Fixed-width integer type',
    def: 'A type from `<stdint.h>` with an exact size on every platform that provides it: `uint8_t`, `int16_t`, `uint32_t`, `uint64_t`. Used wherever hardware or a protocol dictates the width.',
  },
  {
    term: 'size_t',
    def: 'The unsigned integer type of the result of `sizeof`, wide enough for the size of any object. 32 bits on a 32-bit MCU. The correct type for lengths and array indices.',
  },
  {
    term: 'Integer promotion',
    def: 'The rule that operands narrower than `int` (`char`, `short`, `uint8_t`, `uint16_t`) are converted to `int` before arithmetic (to `unsigned int` if `int` cannot hold all their values, as for `uint16_t` on a 16-bit-`int` MCU). It is why `uint8_t + uint8_t` does not wrap at 8 bits until the result is stored.',
  },
  {
    term: 'Usual arithmetic conversions',
    def: 'The rules that bring two operands of a binary operator to a common type. When a signed and an unsigned operand of the same width meet, the signed one is converted to unsigned.',
  },
  {
    term: 'Undefined behaviour',
    def: 'A program operation for which the C standard imposes no requirements, such as signed overflow, out-of-bounds access or dereferencing an invalid pointer. The compiler may assume it never happens, so the visible result can change with optimisation level.',
  },
  {
    term: 'Implementation-defined behaviour',
    def: 'Behaviour the standard leaves to each compiler, which must document its choice: the size of `int`, whether plain `char` is signed, the result of right-shifting a negative value.',
  },
  {
    term: 'Wrap-around',
    def: 'The defined behaviour of unsigned arithmetic when a result does not fit: it is reduced modulo 2ⁿ. `(uint8_t)(250 + 10)` is 4.',
  },
  {
    term: 'Pointer',
    def: 'A variable holding a memory address, with a type that says how many bytes are at that address and how to interpret them. 4 bytes on a 32-bit MCU.',
  },
  {
    term: 'Dereference',
    def: 'Following a pointer to the object it points at, written `*p` (or `p->field` for a struct). Reads or writes as many bytes as the pointed-to type occupies.',
  },
  {
    term: 'NULL',
    def: 'The null pointer constant: a pointer value that points at no object. Dereferencing it is undefined. On many microcontrollers address 0 is readable, so a null dereference may not fault.',
  },
  {
    term: 'Out parameter',
    def: 'A pointer parameter through which a function stores a result in a variable owned by the caller, leaving the return value free to report success or failure.',
  },
  {
    term: 'Dangling pointer',
    def: 'A pointer to an object whose lifetime has ended, for example a local variable of a function that has returned, or a freed heap block.',
  },
  {
    term: 'Pointer arithmetic',
    def: 'Adding an integer to a pointer or subtracting two pointers. The integer counts elements of the pointed-to type, so `p + 1` advances the address by `sizeof(*p)` bytes.',
  },
  {
    term: 'Array decay',
    def: "The automatic conversion of an array name to a pointer to its first element in most expressions, including when passed to a function. The array's length is not carried along.",
  },
  {
    term: 'Off-by-one error',
    def: "A loop or index that goes one element too far or stops one short, typically from writing `<=` where `<` is needed or forgetting a string's terminating zero.",
  },
  {
    term: 'Buffer overflow',
    def: 'Writing beyond the end of a buffer into whatever is stored next: another variable, the next struct field, or a saved return address on the stack.',
  },
  {
    term: 'Mask',
    def: 'A constant with 1 bits in the positions of interest, used with `&`, `|` and `^` to select, set, clear or toggle those bits. `1u << n` is the mask for bit *n*.',
  },
  {
    term: 'Bit field (register field)',
    def: 'A group of adjacent bits in a register that together hold one setting, described by a shift (position of the lowest bit) and a mask. Not the same as the C language feature `int x : 3;`.',
  },
  {
    term: 'Read-modify-write',
    def: 'Updating part of a register or variable by reading it, changing some bits in a CPU register and writing the whole value back. Three steps, so an interrupt can occur between them.',
  },
  {
    term: 'Write-1-to-clear (W1C)',
    def: 'A register bit type, common for status and interrupt flags, where writing 1 clears the flag and writing 0 has no effect. Acknowledge with a plain write of the mask, never with `|=`.',
  },
  {
    term: 'Set/clear register',
    def: 'A write-only companion register in which each 1 written sets (or clears, or toggles) the corresponding bit of another register, and each 0 is ignored. Lets one bit be changed with a single store.',
  },
  {
    term: 'Memory-mapped register',
    def: "A hardware register that appears at a fixed address in the CPU's address space, so that ordinary load and store instructions read and control the peripheral.",
  },
  {
    term: 'CMSIS',
    def: "Arm's Common Microcontroller Software Interface Standard. Among other things it defines the convention of describing each peripheral as a struct of `volatile` register fields accessed through a pointer to its base address.",
  },
  {
    term: 'struct',
    def: 'An aggregate type whose named fields are stored in declaration order at fixed offsets, possibly with padding between them.',
  },
  {
    term: 'union',
    def: 'An aggregate type whose members all start at offset 0 and share the same storage. Its size is that of its largest member.',
  },
  {
    term: 'Type punning',
    def: 'Reading the bytes of an object as if they were a different type, for example through a union or a pointer cast. The result depends on byte order, padding and alignment.',
  },
  {
    term: 'Strict aliasing (effective type rule)',
    def: 'The C rule that an object may be accessed only through an lvalue of its own type (or a qualified or signed/unsigned variant) or through a character type. Reading a `uint8_t` buffer through a `uint32_t *` breaks it and is undefined behaviour, even when the address is aligned. Use `memcpy` or shifts.',
  },
  {
    term: 'Function pointer',
    def: 'A variable holding the address of a function, with a type that fixes the parameters and return type: `int (*fn)(int)`. Called with the normal syntax, `fn(3)`. Must be checked for `NULL` before use.',
  },
  {
    term: 'Dispatch table',
    def: 'A `const` array, usually of structs, that maps a key (command character, message type, state) to a function pointer. Adding a case means adding a row. The key must be validated before it selects an entry.',
  },
  {
    term: 'Sequence point',
    def: 'A point in execution, such as the end of a full expression, at which all side effects of earlier evaluations are complete. Modifying one object twice between two sequence points (`i = i++`) is undefined behaviour.',
  },
  {
    term: 'enum',
    def: 'A type that gives names to integer constants. An enum variable is an ordinary integer and can hold values that are not among its enumerators.',
  },
  {
    term: 'Endianness',
    def: 'The order in which the bytes of a multi-byte value are stored. Little-endian puts the least significant byte at the lowest address (Cortex-M, RISC-V, ESP32, x86); big-endian puts the most significant byte first (most network protocols).',
  },
  {
    term: 'volatile',
    def: "A type qualifier telling the compiler that an object may change, or have effects, outside the program's visible flow. Every read and write written in the source must then be performed, in order. It does not make any operation atomic.",
  },
  {
    term: 'const',
    def: 'A type qualifier promising that the program will not modify an object through that name. File-scope const objects are placed in read-only memory (flash on an MCU).',
  },
  {
    term: 'As-if rule',
    def: 'The principle that a compiler may transform a program in any way that preserves its observable behaviour. It is why reads of a non-volatile variable can be hoisted out of a loop.',
  },
  {
    term: 'Storage duration',
    def: 'How long an object exists: static (the whole run), automatic (until its block ends) or allocated (from `malloc` until `free`).',
  },
  {
    term: 'static',
    def: 'On a local variable: static storage duration, so the value persists between calls. On a file-scope variable or function: internal linkage, so the name is private to that source file.',
  },
  {
    term: '.data / .bss / .rodata',
    def: 'Linker sections. `.data` holds initialised writable variables (in RAM, initial values copied from flash at start-up), `.bss` holds zero-initialised variables (in RAM), `.rodata` holds constants and string literals (in flash).',
  },
  {
    term: 'Heap fragmentation',
    def: 'The state of a heap whose free memory is split into many small pieces, so that an allocation fails although the total free space is sufficient.',
  },
  {
    term: 'Memory pool',
    def: 'A fixed number of equally sized blocks reserved in advance and handed out on request. It cannot fragment and its allocation time is bounded.',
  },
  {
    term: 'Interrupt service routine (ISR)',
    def: 'A function the CPU runs in response to a hardware event, preempting the main program between two instructions.',
  },
  {
    term: 'Atomic operation',
    def: 'An operation that cannot be observed half-done by an interrupt or another thread. A single aligned word-sized load or store is atomic on the MCUs in this course; a read-modify-write is not.',
  },
  {
    term: 'Race condition',
    def: "A defect in which the result depends on the relative timing of two execution contexts accessing the same data, such as an ISR updating a variable between the main program's read and write of it.",
  },
  {
    term: 'Critical section',
    def: 'A short stretch of code that must not be interleaved with another context, usually protected on a bare-metal MCU by masking interrupts and then restoring the previous interrupt state.',
  },
  {
    term: 'Reentrant function',
    def: 'A function that can safely be interrupted and called again before the first call finishes. It uses only its arguments and locals: no static buffers and no unprotected shared state.',
  },
  {
    term: 'Ring buffer',
    def: 'A fixed-size array used as a queue with a head index for writing and a tail index for reading, both wrapping at the end. With one producer and one consumer it needs no lock on a single-core MCU.',
  },
  {
    term: 'Torn read',
    def: 'Reading a multi-word value while it is being updated, so that part of the result is old and part is new.',
  },
  {
    term: 'Alignment',
    def: "The requirement that an object's address be a multiple of a power of two determined by its type (typically 4 for `uint32_t` on a 32-bit MCU).",
  },
  {
    term: 'Padding',
    def: 'Unused bytes the compiler inserts between struct fields and after the last one so that every field, and every element of an array of the struct, is correctly aligned.',
  },
  {
    term: 'Packed struct',
    def: 'A struct declared with a compiler extension such as `__attribute__((packed))` so that it has no padding. Its fields may be misaligned; taking their address yields pointers that are unsafe to dereference on cores that require alignment.',
  },
  {
    term: 'Unaligned access',
    def: 'A load or store of a multi-byte value at an address that is not a multiple of its alignment. Some cores perform it more slowly; others, such as Cortex-M0/M0+, raise a fault.',
  },
  {
    term: 'Serialisation',
    def: 'Converting an in-memory value into a defined sequence of bytes for transmission or storage, field by field, with explicit byte order and no padding. The reverse is parsing or deserialisation.',
  },
  {
    term: 'Null terminator',
    def: 'The zero byte that marks the end of a C string. A string of *n* characters needs *n* + 1 bytes. Functions such as `strlen` and `printf("%s")` read until they find it.',
  },
  {
    term: 'Over-read',
    def: 'Reading beyond the end of a buffer, for example because a length field claims more data than was received or a string lacks its terminator. It leaks adjacent memory instead of corrupting it.',
  },
  {
    term: 'Fail closed',
    def: 'A design in which any error or unexpected condition leads to the safe outcome (deny, reject, stop) because success is only set after every check has positively passed.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: "Linker: `undefined reference to 'uart_init'`",
    area: 'Build',
    causes:
      'The function is declared (the compiler was satisfied) but no linked object file defines it. The `.c` file that implements it is not in the build, the name or signature is spelled differently in the definition, the definition is `static`, or it sits inside an `#if` that is false. For C called from C++, a missing `extern "C"`.',
    fix: 'Confirm the source file is listed in the build system and actually compiled (look for its `.o`). Run `nm file.o | grep uart_init` to see whether the symbol is defined (`T`) or only referenced (`U`). Compare the spelling in header and source.',
  },
  {
    symptom: "Compiler: `implicit declaration of function 'delay_ms'`",
    area: 'Build',
    causes:
      'The function is called before any declaration of it has been seen in this translation unit: the header is not included, the prototype is missing from the header, or the name is misspelled. In C99 and later this is not valid C; older compilers assumed a function returning `int`, which corrupts non-`int` return values.',
    fix: 'Include the header that declares the function, or add the prototype to it. Treat this warning as an error (`-Werror=implicit-function-declaration`).',
  },
  {
    symptom: "Linker: `multiple definition of 'buffer'`",
    area: 'Build',
    causes:
      'A variable or non-inline function is *defined* in a header, so every `.c` file that includes it creates its own copy. Include guards do not help: they act within one translation unit, not across them.',
    fix: 'Put `extern uint8_t buffer[64];` in the header and the single definition `uint8_t buffer[64];` in one `.c` file. Functions defined in headers must be `static inline`.',
  },
  {
    symptom: 'Works at `-O0`, fails or hangs at `-O2` / `-Os`',
    area: 'Optimisation',
    causes:
      'Most often a variable shared with an interrupt handler, or a hardware register, that is not `volatile`, so the optimiser caches it. Next most often undefined behaviour: an uninitialised local, signed overflow, an out-of-bounds access, a missing `return`, or a strict-aliasing violation through a pointer cast. Occasionally timing: optimised code reaches a peripheral before it is ready.',
    fix: 'Check every ISR-shared variable and register definition for `volatile`. Build with `-Wall -Wextra` and fix all warnings. Run the logic on a PC with `-fsanitize=address,undefined`. Do not "fix" it by lowering the optimisation level or by adding `volatile` to unrelated variables: that hides the defect.',
  },
  {
    symptom: 'A wait loop on a flag never exits although the interrupt handler runs',
    area: 'Optimisation',
    causes:
      'The flag is not `volatile`. The compiler read it once before the loop and generated an infinite loop, exactly as shown in the volatile lesson.',
    fix: "Declare the flag `volatile`. Inspect the generated code (`objdump -d` or the compiler's `-S` output) to confirm that the load is inside the loop.",
  },
  {
    symptom: 'HardFault (or bus/usage fault) when reading a multi-byte field from a packet buffer',
    area: 'Runtime',
    causes:
      "An unaligned access: a `uint8_t *` was cast to `uint32_t *` or to a struct pointer and dereferenced at an address that is not a multiple of the type's alignment. Cortex-M0/M0+ cores fault on this; the same code may run on a Cortex-M3/M4.",
    fix: 'Assemble the value from bytes with shifts, or `memcpy` it into a correctly typed variable. In a debugger, the faulting instruction is a word or halfword load and the address register holds an odd or non-multiple-of-4 value.',
  },
  {
    symptom: 'HardFault or garbage data shortly after start-up; a pointer in the debugger shows `0x00000000`',
    area: 'Runtime',
    causes:
      'A NULL pointer is being dereferenced: an initialisation function was not called, an allocation or lookup failed and its result was not checked, or a struct of function pointers was not filled in. On many Cortex-M parts a *read* near address 0 returns vector-table contents without faulting, so the failure may appear later, when the bogus value is used.',
    fix: 'Check every pointer returned by a function that can fail before using it. Walk back from the faulting line to where the pointer was supposed to be set. Calling through a null function pointer typically faults at once with the program counter near 0.',
  },
  {
    symptom: 'A variable changes "by itself"',
    area: 'Runtime',
    causes:
      'Something else is writing to its memory: an out-of-bounds write to a neighbouring array, a stack overflow reaching static data, a dangling pointer to a stack frame that has been reused, or an interrupt handler modifying it. Less often, it is uninitialised and was never the value you assumed.',
    fix: "Set a data watchpoint on the variable's address and let the debugger stop at the instruction that writes it. Look in the map file for what is placed immediately before it. Check array bounds in code that touches its neighbours, and check stack usage.",
  },
  {
    symptom: 'A counter or flag occasionally loses an update; totals drift over hours',
    area: 'Concurrency',
    causes:
      'A non-atomic read-modify-write on data shared between the main program and an ISR (`count--`, `flags |= x`, or RMW on a shared register). The interrupt lands between the load and the store a few times per million operations.',
    fix: "Protect the main program's update with a short critical section, use the peripheral's set/clear registers, or restructure so that each side writes only its own variable. `volatile` alone does not fix it.",
  },
  {
    symptom: 'Setting one register bit clears others, or enabling one feature disables another',
    area: 'Registers',
    causes:
      'The register is written with `=` and a single-bit value, replacing all 32 bits; or a multi-bit field is updated with `|=` without first clearing it, so old and new values are merged.',
    fix: 'Use `|=` and `&= ~mask` for single bits of RW registers. For fields, clear with `& ~FIELD_MASK`, then OR in `(value << SHIFT) & FIELD_MASK`, and write once.',
  },
  {
    symptom: 'An interrupt flag will not clear, or the handler runs continuously',
    area: 'Registers',
    causes:
      'The flag is write-1-to-clear and the code writes 0 to it (`STATUS &= ~FLAG`), or the handler never acknowledges the source at all. Some flags are cleared by reading a data register instead.',
    fix: "Read the register description for the bit's access type. For W1C, write `STATUS = FLAG;`. Make sure the acknowledgement is on every path through the handler.",
  },
  {
    symptom: 'Interrupt or error events are occasionally missed after another flag is acknowledged',
    area: 'Registers',
    causes:
      '`STATUS |= FLAG` on a write-1-to-clear register. The value read back includes every pending flag, so the write clears all of them, including ones not yet handled.',
    fix: 'Acknowledge only what was handled, with a plain assignment of that mask.',
  },
  {
    symptom: 'Printed string shows extra characters or garbage after the expected text',
    area: 'Strings',
    causes:
      'The string has no terminating zero: `strncpy` filled the buffer completely, the buffer is one byte too small for the text plus terminator, or the bytes were assembled by hand without adding it.',
    fix: "After every bounded copy, write `buf[size - 1] = '\\0';`, or use `snprintf`, which always terminates. Size buffers as maximum length + 1.",
  },
  {
    symptom: 'A checksum or copy handles only the first 4 bytes of a buffer',
    area: 'Pointers',
    causes:
      '`sizeof` was applied to a pointer parameter, giving the size of the pointer (4 on a 32-bit MCU) instead of the buffer.',
    fix: 'Pass the length as a separate `size_t` parameter. Use `sizeof(array)` only in the scope where the array is declared.',
  },
  {
    symptom: 'A multi-byte protocol field has its bytes swapped (0x0102 arrives as 0x0201)',
    area: 'Data',
    causes:
      "The value was copied to or from the wire with `memcpy`, a union or a pointer cast, which uses the CPU's byte order, while the protocol specifies the other one.",
    fix: "Encode and decode with shifts so that the byte order is written in the code: `(b[0] << 8) | b[1]` for big-endian. Do not rely on the host's endianness.",
  },
  {
    symptom: '`malloc` returns NULL after hours or days although little memory is in use',
    area: 'Memory',
    causes: 'Heap fragmentation from allocating and freeing blocks of varying sizes, or a slow leak on an error path.',
    fix: 'Replace run-time allocation with static buffers or fixed-size pools. If a heap must stay, allocate once at start-up, track the high-water mark, and check every result.',
  },
  {
    symptom: 'A function returns a string that is correct in the debugger but garbage when printed by the caller',
    area: 'Pointers',
    causes:
      'It returns the address of a local array. The stack frame is released on return and the next call overwrites it. GCC warns "function returns address of local variable".',
    fix: 'Have the caller pass a buffer and its size. A `static` buffer survives the return but is shared by all callers and is not reentrant.',
  },
  {
    symptom: 'Comparison such as `if (len < sizeof(buf))` or `if (i >= 0)` behaves wrongly for negative or zero values',
    area: 'Types',
    causes:
      'A signed value is compared with an unsigned one and converted to unsigned first, so −1 becomes 4 294 967 295; or an unsigned variable is tested for being negative, which is never true.',
    fix: 'Keep sizes and indices in `size_t`. Build with `-Wextra` (enables `-Wsign-compare` and `-Wtype-limits`) and resolve each warning by fixing the types, not by adding a cast.',
  },
];

export const refs: Reference[] = [
  {
    org: 'ISO/IEC JTC1/SC22/WG14',
    title: 'N1570: committee draft of ISO/IEC 9899:2011 (C11)',
    url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
    note: 'The freely available draft of the C standard. §6.3 conversions, §6.5 expressions, §6.7.3 qualifiers, Annex J for the lists of undefined and implementation-defined behaviour.',
  },
  {
    org: 'GNU',
    title: 'GCC manual: options that control optimization',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Optimize-Options.html',
    note: 'What -O0, -O2 and -Os enable.',
  },
  {
    org: 'GNU',
    title: 'GCC manual: C implementation-defined behavior',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/C-Implementation.html',
    note: "GCC's documented choices for integers, structures, enums and qualifiers.",
  },
  {
    org: 'GNU',
    title: 'GCC manual: when is a volatile object accessed?',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Volatiles.html',
  },
  {
    org: 'GNU',
    title: 'GCC manual: common type, variable and function attributes',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Common-Type-Attributes.html',
    note: 'packed, aligned; see also the function-attribute pages for interrupt and warn_unused_result.',
  },
  {
    org: 'GNU',
    title: 'GCC manual: options to request or suppress warnings',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html',
  },
  {
    org: 'Arm',
    title: 'CMSIS-Core (Cortex-M): peripheral access and core register access',
    url: 'https://arm-software.github.io/CMSIS_6/latest/Core/index.html',
    note: 'Register struct conventions, __IO/__I/__O, __disable_irq and PRIMASK access functions.',
  },
  {
    org: 'Arm',
    title: 'CMSIS source repository',
    url: 'https://github.com/ARM-software/CMSIS_6',
    note: 'Core headers such as cmsis_gcc.h and core_cm4.h.',
  },
  {
    org: 'SEI / Carnegie Mellon University',
    title: 'SEI CERT C Coding Standard',
    url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
    note: 'Rules cited in this section: INT30-C, INT31-C, INT34-C, ARR30-C, ARR01-C, STR31-C, EXP34-C, EXP36-C, MEM30-C, DCL30-C, ERR33-C.',
  },
];
