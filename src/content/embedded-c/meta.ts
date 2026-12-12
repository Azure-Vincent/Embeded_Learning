// Embedded C: section intro, skills, glossary, troubleshooting and references.

import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';

export const intro = `If you know Python, JavaScript or Java, you can already read most C. That doesn't mean you know C on a
microcontroller. The syntax looks familiar, but the model underneath is different. A variable is a fixed number of
bytes at an address. Arithmetic happens at fixed widths. Nothing checks an array index. And the "objects" you'll
manipulate most are hardware registers that change on their own.

This section teaches C **as it meets the machine**. Each lesson starts from something that goes wrong in real
firmware and explains the rule behind it. Then you predict, run, write, extend and debug code in the C lab.

The lab runs your code on **Bench-MCU**, a fictional simulated 32-bit microcontroller with byte-accurate memory. That
accuracy is the point: an out-of-bounds write really corrupts its neighbour, and a missing status poll really loses a
UART byte. Bench-MCU's registers match no real chip, so the habits you build here transfer and the addresses do not.

Every code example is labelled with how it was checked. \`host-tested\` examples were compiled with
\`gcc -Wall -Wextra -std=c11\` and run on a Linux PC, and lab exercises run in the simulator. Nothing in this section
was run on physical hardware. So wherever a lesson describes real-chip behaviour, it tells you what you should see and
how to check it yourself.

A few topics are left for later sections. State machines, hardware abstraction layers, build systems and linker
scripts are covered in the firmware engineering section. The memory-safety bugs you meet here are attacked and
defended in the security section.`;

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
    def: "What the compiler actually works on: one `.c` file after the preprocessor has pasted in all its `#include`s and expanded its macros. The compiler processes one translation unit at a time and knows nothing about the others, which is why you need headers.",
  },
  {
    term: 'Declaration',
    def: "A statement that tells the compiler a name and its type (`void uart_putc(char c);`, `extern int count;`) without creating the function body or the storage. Headers are where you put declarations.",
  },
  {
    term: 'Definition',
    def: 'The declaration that actually creates the thing: a function with its body, or a variable with its storage. Each one must exist exactly once in the whole program.',
  },
  {
    term: 'Linker',
    def: 'The tool that runs after the compiler. It combines the object files, resolves each referenced symbol to the address of its definition, and places code and data at the addresses the linker script gives. When you see "undefined reference" or "multiple definition", the message came from the linker.',
  },
  {
    term: 'Include guard',
    def: "The `#ifndef NAME_H` / `#define NAME_H` / `#endif` wrapper you put around a header. If the header gets included a second time in the same translation unit, the guard makes that second inclusion expand to nothing.",
  },
  {
    term: 'Preprocessor',
    def: 'The first translation stage. It only substitutes text: `#include`, `#define`, `#if`. It knows nothing about C types or scopes.',
  },
  {
    term: 'Macro',
    def: 'A name defined with `#define` that the preprocessor replaces with text. A function-like macro pastes its arguments in as text. That is why the arguments and the whole body need parentheses, and why an argument with side effects may be evaluated more than once.',
  },
  {
    term: 'Fixed-width integer type',
    def: "A type from `<stdint.h>` that has an exact size on every platform that provides it: `uint8_t`, `int16_t`, `uint32_t`, `uint64_t`. You use one wherever hardware or a protocol dictates the width.",
  },
  {
    term: 'size_t',
    def: "The unsigned integer type that `sizeof` returns. It's wide enough for the size of any object, which makes it 32 bits on a 32-bit MCU. It's the correct type for lengths and array indices.",
  },
  {
    term: 'Integer promotion',
    def: "The rule that operands narrower than `int` (`char`, `short`, `uint8_t`, `uint16_t`) are converted to `int` before arithmetic. If `int` can't hold all their values, they go to `unsigned int` instead, as `uint16_t` does on an MCU with a 16-bit `int`. Promotion is why `uint8_t + uint8_t` doesn't wrap at 8 bits until you store the result.",
  },
  {
    term: 'Usual arithmetic conversions',
    def: 'The rules that bring the two operands of a binary operator to a common type. The case to remember: when a signed and an unsigned operand of the same width meet, the signed one is converted to unsigned.',
  },
  {
    term: 'Undefined behaviour',
    def: 'A program operation for which the C standard imposes no requirements at all, such as signed overflow, out-of-bounds access or dereferencing an invalid pointer. The compiler may assume it never happens, so what you see can change with the optimisation level.',
  },
  {
    term: 'Implementation-defined behaviour',
    def: 'Behaviour the standard leaves to each compiler, on condition that the compiler documents its choice. Examples are the size of `int`, whether plain `char` is signed, and the result of right-shifting a negative value.',
  },
  {
    term: 'Wrap-around',
    def: "What unsigned arithmetic does when a result doesn't fit: the result is reduced modulo 2ⁿ. This is defined behaviour. For example, `(uint8_t)(250 + 10)` is 4.",
  },
  {
    term: 'Pointer',
    def: "A variable that holds a memory address. Its type says how many bytes are at that address and how to interpret them. A pointer is 4 bytes on a 32-bit MCU.",
  },
  {
    term: 'Dereference',
    def: 'To follow a pointer to the object it points at. You write it `*p` (or `p->field` for a struct). A dereference reads or writes as many bytes as the pointed-to type occupies.',
  },
  {
    term: 'NULL',
    def: "The null pointer constant: a pointer value that points at no object. Dereferencing it is undefined. On many microcontrollers address 0 is readable, so a null dereference may not fault, and you can't count on a crash to reveal it.",
  },
  {
    term: 'Out parameter',
    def: 'A pointer parameter that a function uses to store a result in a variable owned by the caller. That leaves the return value free to report success or failure.',
  },
  {
    term: 'Dangling pointer',
    def: 'A pointer to an object whose lifetime has ended. Two common examples are a pointer to a local variable of a function that has returned, and a pointer to a freed heap block.',
  },
  {
    term: 'Pointer arithmetic',
    def: 'Adding an integer to a pointer, or subtracting two pointers. The integer counts elements of the pointed-to type, not bytes, so `p + 1` advances the address by `sizeof(*p)` bytes.',
  },
  {
    term: 'Array decay',
    def: "The automatic conversion of an array name to a pointer to its first element. It happens in most expressions, including when you pass the array to a function. The array's length is not carried along, so you have to pass it yourself.",
  },
  {
    term: 'Off-by-one error',
    def: "A loop or index that goes one element too far or stops one short. It typically comes from writing `<=` where you need `<`, or from forgetting a string's terminating zero.",
  },
  {
    term: 'Buffer overflow',
    def: 'Writing beyond the end of a buffer into whatever is stored next. That might be another variable, the next struct field, or a saved return address on the stack.',
  },
  {
    term: 'Mask',
    def: 'A constant with 1 bits in the positions you care about. You use it with `&`, `|` and `^` to select, set, clear or toggle those bits. `1u << n` is the mask for bit *n*.',
  },
  {
    term: 'Bit field (register field)',
    def: "A group of adjacent bits in a register that together hold one setting. You describe it with a shift (the position of its lowest bit) and a mask. Don't confuse it with the C language feature `int x : 3;`, which is a different thing with the same name.",
  },
  {
    term: 'Read-modify-write',
    def: 'Updating part of a register or variable by reading it, changing some bits in a CPU register, and writing the whole value back. That is three separate steps, so an interrupt can occur between them.',
  },
  {
    term: 'Write-1-to-clear (W1C)',
    def: 'A kind of register bit, common for status and interrupt flags, where writing 1 clears the flag and writing 0 has no effect. To acknowledge a flag you do a plain write of its mask. Never use `|=`.',
  },
  {
    term: 'Set/clear register',
    def: 'A write-only companion to another register. Each 1 you write sets (or clears, or toggles) the corresponding bit of the other register, and each 0 is ignored. It lets you change one bit with a single store.',
  },
  {
    term: 'Memory-mapped register',
    def: "A hardware register that appears at a fixed address in the CPU's address space. Because it has an address, ordinary load and store instructions can read and control the peripheral.",
  },
  {
    term: 'CMSIS',
    def: "Arm's Common Microcontroller Software Interface Standard. Among other things, it defines the convention you'll see in vendor headers: each peripheral is described as a struct of `volatile` register fields and accessed through a pointer to its base address.",
  },
  {
    term: 'struct',
    def: 'An aggregate type with named fields. The fields are stored in declaration order at fixed offsets, possibly with padding between them.',
  },
  {
    term: 'union',
    def: 'An aggregate type whose members all start at offset 0 and share the same storage. Its size is the size of its largest member.',
  },
  {
    term: 'Type punning',
    def: 'Reading the bytes of an object as if they were a different type, for example through a union or a pointer cast. What you get depends on byte order, padding and alignment.',
  },
  {
    term: 'Strict aliasing (effective type rule)',
    def: "The C rule that you may access an object only through an lvalue of its own type (or a qualified or signed/unsigned variant of it) or through a character type. Reading a `uint8_t` buffer through a `uint32_t *` breaks the rule and is undefined behaviour, even when the address is aligned. Use `memcpy` or shifts instead.",
  },
  {
    term: 'Function pointer',
    def: 'A variable that holds the address of a function. Its type fixes the parameters and the return type: `int (*fn)(int)`. You call through it with the normal syntax, `fn(3)`, and you must check it for `NULL` before you do.',
  },
  {
    term: 'Dispatch table',
    def: 'A `const` array, usually of structs, that maps a key (a command character, a message type, a state) to a function pointer. To add a case you add a row. The key must be validated before it selects an entry.',
  },
  {
    term: 'Sequence point',
    def: 'A point in execution, such as the end of a full expression, where all side effects of earlier evaluations are complete. If you modify one object twice between two sequence points (`i = i++`), that is undefined behaviour.',
  },
  {
    term: 'enum',
    def: "A type that gives names to integer constants. An enum variable is an ordinary integer underneath, so it can hold values that aren't among its enumerators.",
  },
  {
    term: 'Endianness',
    def: 'The order in which the bytes of a multi-byte value are stored. Little-endian puts the least significant byte at the lowest address (Cortex-M, RISC-V, ESP32, x86). Big-endian puts the most significant byte first (most network protocols).',
  },
  {
    term: 'volatile',
    def: "A type qualifier that tells the compiler an object may change, or have effects, outside the program's visible flow. The compiler must then perform every read and write you wrote in the source, in order. It does not make any operation atomic.",
  },
  {
    term: 'const',
    def: 'A type qualifier that promises the program will not modify an object through that name. File-scope const objects are placed in read-only memory, which on an MCU is flash.',
  },
  {
    term: 'As-if rule',
    def: "The principle that a compiler may transform your program in any way that preserves its observable behaviour. It's the reason reads of a non-volatile variable can be hoisted out of a loop.",
  },
  {
    term: 'Storage duration',
    def: 'How long an object exists. There are three kinds: static (the whole run), automatic (until its block ends) and allocated (from `malloc` until `free`).',
  },
  {
    term: 'static',
    def: 'A keyword with two meanings, depending on where you put it. On a local variable it gives static storage duration, so the value persists between calls. On a file-scope variable or function it gives internal linkage, so the name is private to that source file.',
  },
  {
    term: '.data / .bss / .rodata',
    def: 'Three linker sections. `.data` holds initialised writable variables (they live in RAM, and their initial values are copied from flash at start-up). `.bss` holds zero-initialised variables (in RAM). `.rodata` holds constants and string literals (in flash).',
  },
  {
    term: 'Heap fragmentation',
    def: 'The state of a heap whose free memory has been split into many small pieces. An allocation can then fail even though the total free space is enough.',
  },
  {
    term: 'Memory pool',
    def: "A fixed number of equally sized blocks, reserved in advance and handed out on request. Because every block is the same size, a pool can't fragment, and its allocation time is bounded.",
  },
  {
    term: 'Interrupt service routine (ISR)',
    def: 'A function the CPU runs in response to a hardware event. It preempts the main program, cutting in between two of its instructions.',
  },
  {
    term: 'Atomic operation',
    def: "An operation that an interrupt or another thread can't observe half-done. On the MCUs in this course, a single aligned word-sized load or store is atomic. A read-modify-write is not.",
  },
  {
    term: 'Race condition',
    def: "A defect where the result depends on the relative timing of two execution contexts that access the same data. A typical case is an ISR updating a variable between the main program's read of it and its write.",
  },
  {
    term: 'Critical section',
    def: 'A short stretch of code that must not be interleaved with another context. On a bare-metal MCU you usually protect it by masking interrupts and then restoring the previous interrupt state.',
  },
  {
    term: 'Reentrant function',
    def: 'A function that can safely be interrupted and called again before the first call finishes. To be reentrant it uses only its arguments and locals, with no static buffers and no unprotected shared state.',
  },
  {
    term: 'Ring buffer',
    def: 'A fixed-size array used as a queue. It has a head index for writing and a tail index for reading, and both wrap round at the end of the array. With one producer and one consumer it needs no lock on a single-core MCU.',
  },
  {
    term: 'Torn read',
    def: 'Reading a multi-word value while it is being updated, so that part of what you read is old and part is new.',
  },
  {
    term: 'Alignment',
    def: "The requirement that an object's address be a multiple of some power of two, which its type determines. For `uint32_t` on a 32-bit MCU it is typically 4.",
  },
  {
    term: 'Padding',
    def: 'Unused bytes that the compiler inserts between struct fields and after the last one. They are there so that every field, and every element of an array of the struct, is correctly aligned.',
  },
  {
    term: 'Packed struct',
    def: 'A struct declared with a compiler extension such as `__attribute__((packed))` so that it has no padding. Its fields may then be misaligned. If you take the address of one, you get a pointer that is unsafe to dereference on cores that require alignment.',
  },
  {
    term: 'Unaligned access',
    def: "A load or store of a multi-byte value at an address that isn't a multiple of its alignment. Some cores perform it more slowly. Others, such as Cortex-M0/M0+, raise a fault.",
  },
  {
    term: 'Serialisation',
    def: 'Converting an in-memory value into a defined sequence of bytes for transmission or storage. You do it field by field, with explicit byte order and no padding. Going the other way is called parsing or deserialisation.',
  },
  {
    term: 'Null terminator',
    def: 'The zero byte that marks the end of a C string. Because of it, a string of *n* characters needs *n* + 1 bytes. Functions such as `strlen` and `printf("%s")` keep reading until they find it.',
  },
  {
    term: 'Over-read',
    def: "Reading beyond the end of a buffer. It happens, for example, when a length field claims more data than was received, or when a string lacks its terminator. An over-read doesn't corrupt adjacent memory. It leaks it.",
  },
  {
    term: 'Fail closed',
    def: 'A design in which any error or unexpected condition leads to the safe outcome (deny, reject, stop). It works because success is only set after every check has positively passed.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: "Linker: `undefined reference to 'uart_init'`",
    area: 'Build',
    causes:
      'The function is declared, which was enough for the compiler, but no object file in the link defines it. There are a few usual reasons. The `.c` file that implements it isn\'t in the build. The name or signature is spelled differently in the definition. The definition is `static`. Or the definition sits inside an `#if` that is false. If you\'re calling C from C++, the cause can be a missing `extern "C"`.',
    fix: "First confirm the source file is listed in your build system and was actually compiled (look for its `.o`). Then run `nm file.o | grep uart_init`, which shows you whether the symbol is defined (`T`) or only referenced (`U`). Finally, compare the spelling in the header and the source.",
  },
  {
    symptom: "Compiler: `implicit declaration of function 'delay_ms'`",
    area: 'Build',
    causes:
      "You're calling the function before the compiler has seen any declaration of it in this translation unit. Either the header isn't included, the prototype is missing from the header, or the name is misspelled. In C99 and later this isn't valid C. Older compilers assumed a function returning `int`, and that assumption corrupts any return value that isn't an `int`.",
    fix: 'Include the header that declares the function, or add the prototype to that header. Then treat this warning as an error from now on (`-Werror=implicit-function-declaration`).',
  },
  {
    symptom: "Linker: `multiple definition of 'buffer'`",
    area: 'Build',
    causes:
      "A variable or non-inline function is *defined* in a header, so every `.c` file that includes it creates its own copy. Include guards don't help here: a guard works within one translation unit, and this is a clash across several.",
    fix: 'Put the declaration `extern uint8_t buffer[64];` in the header, and put the single definition `uint8_t buffer[64];` in one `.c` file. Any function you define in a header must be `static inline`.',
  },
  {
    symptom: 'Works at `-O0`, fails or hangs at `-O2` / `-Os`',
    area: 'Optimisation',
    causes:
      "The most common cause is a variable shared with an interrupt handler, or a hardware register, that isn't `volatile`, so the optimiser caches it. The next most common is undefined behaviour: an uninitialised local, signed overflow, an out-of-bounds access, a missing `return`, or a strict-aliasing violation through a pointer cast. Occasionally it's timing: the optimised code reaches a peripheral before the peripheral is ready.",
    fix: "Check every ISR-shared variable and every register definition for `volatile`. Build with `-Wall -Wextra` and fix all the warnings. Run the logic on a PC with `-fsanitize=address,undefined`. Do not \"fix\" it by lowering the optimisation level or by adding `volatile` to unrelated variables. That hides the defect and leaves it in your code.",
  },
  {
    symptom: 'A wait loop on a flag never exits although the interrupt handler runs',
    area: 'Optimisation',
    causes:
      "The flag isn't `volatile`. The compiler read it once before the loop and then generated an infinite loop, exactly as the volatile lesson shows.",
    fix: "Declare the flag `volatile`. Then look at the generated code (`objdump -d`, or the compiler's `-S` output) to confirm that the load is now inside the loop.",
  },
  {
    symptom: 'HardFault (or bus/usage fault) when reading a multi-byte field from a packet buffer',
    area: 'Runtime',
    causes:
      "This is an unaligned access. A `uint8_t *` was cast to `uint32_t *` or to a struct pointer, and then dereferenced at an address that isn't a multiple of the type's alignment. Cortex-M0/M0+ cores fault on this. The same code may run on a Cortex-M3/M4, which is why it can go unnoticed.",
    fix: "Assemble the value from bytes with shifts, or `memcpy` it into a correctly typed variable. To confirm the diagnosis in a debugger, look at the faulting instruction: you should see a word or halfword load, with an address register holding a value that is odd or isn't a multiple of 4.",
  },
  {
    symptom: 'HardFault or garbage data shortly after start-up; a pointer in the debugger shows `0x00000000`',
    area: 'Runtime',
    causes:
      "A NULL pointer is being dereferenced. Either an initialisation function wasn't called, an allocation or lookup failed and nobody checked its result, or a struct of function pointers wasn't filled in. On many Cortex-M parts a *read* near address 0 returns vector-table contents without faulting, so the failure may only show up later, when the bogus value is used.",
    fix: 'Check every pointer returned by a function that can fail, before you use it. Then walk back from the faulting line to the place where the pointer was supposed to be set. One clue: calling through a null function pointer typically faults at once, with the program counter near 0.',
  },
  {
    symptom: 'A variable changes "by itself"',
    area: 'Runtime',
    causes:
      "Variables don't change by themselves, so something else is writing to that memory. The candidates are an out-of-bounds write to a neighbouring array, a stack overflow reaching static data, a dangling pointer to a stack frame that has been reused, or an interrupt handler modifying it. Less often, the variable is uninitialised and never held the value you assumed.",
    fix: "Set a data watchpoint on the variable's address and let the debugger stop at the instruction that writes it. Look in the map file to see what is placed immediately before it. Check the array bounds in any code that touches its neighbours, and check stack usage.",
  },
  {
    symptom: 'A counter or flag occasionally loses an update; totals drift over hours',
    area: 'Concurrency',
    causes:
      'A non-atomic read-modify-write on data shared between the main program and an ISR (`count--`, `flags |= x`, or a read-modify-write on a shared register). The interrupt only lands between the load and the store a few times per million operations, which is why the loss is occasional.',
    fix: "You have three options. Protect the main program's update with a short critical section, use the peripheral's set/clear registers, or restructure the code so that each side writes only its own variable. `volatile` alone does not fix it.",
  },
  {
    symptom: 'Setting one register bit clears others, or enabling one feature disables another',
    area: 'Registers',
    causes:
      "There are two ways this happens. The register is written with `=` and a single-bit value, which replaces all 32 bits. Or a multi-bit field is updated with `|=` without being cleared first, so the old and new values get merged.",
    fix: 'For single bits of RW registers, use `|=` and `&= ~mask`. For fields, clear with `& ~FIELD_MASK`, then OR in `(value << SHIFT) & FIELD_MASK`, and write the result once.',
  },
  {
    symptom: 'An interrupt flag will not clear, or the handler runs continuously',
    area: 'Registers',
    causes:
      "The flag is write-1-to-clear and your code writes 0 to it (`STATUS &= ~FLAG`), or the handler never acknowledges the source at all. Some flags work differently again: they're cleared by reading a data register.",
    fix: "Read the register description to find the bit's access type. For W1C, write `STATUS = FLAG;`. Then make sure the acknowledgement happens on every path through the handler.",
  },
  {
    symptom: 'Interrupt or error events are occasionally missed after another flag is acknowledged',
    area: 'Registers',
    causes:
      "The code does `STATUS |= FLAG` on a write-1-to-clear register. The value it reads back includes every pending flag, so the write clears all of them, including ones you haven't handled yet.",
    fix: 'Acknowledge only what you handled, with a plain assignment of that mask.',
  },
  {
    symptom: 'Printed string shows extra characters or garbage after the expected text',
    area: 'Strings',
    causes:
      'The string has no terminating zero, so the print keeps going into whatever follows. Either `strncpy` filled the buffer completely, the buffer is one byte too small for the text plus its terminator, or the bytes were assembled by hand and nobody added it.',
    fix: "After every bounded copy, write `buf[size - 1] = '\\0';`. Or use `snprintf`, which always terminates. Size your buffers as maximum length + 1.",
  },
  {
    symptom: 'A checksum or copy handles only the first 4 bytes of a buffer',
    area: 'Pointers',
    causes:
      '`sizeof` was applied to a pointer parameter. That gives the size of the pointer (4 on a 32-bit MCU), not the size of the buffer it points at.',
    fix: 'Pass the length as a separate `size_t` parameter. Only use `sizeof(array)` in the scope where the array is declared.',
  },
  {
    symptom: 'A multi-byte protocol field has its bytes swapped (0x0102 arrives as 0x0201)',
    area: 'Data',
    causes:
      "The value was copied to or from the wire with `memcpy`, a union or a pointer cast. All three use the CPU's byte order, and the protocol specifies the other one.",
    fix: "Encode and decode with shifts, so that the byte order is written out in the code: `(b[0] << 8) | b[1]` for big-endian. Don't rely on the host's endianness.",
  },
  {
    symptom: '`malloc` returns NULL after hours or days although little memory is in use',
    area: 'Memory',
    causes:
      'Either the heap has fragmented, because blocks of varying sizes were allocated and freed, or there is a slow leak on an error path.',
    fix: 'Replace run-time allocation with static buffers or fixed-size pools. If you have to keep a heap, allocate once at start-up, track the high-water mark, and check every result.',
  },
  {
    symptom: 'A function returns a string that is correct in the debugger but garbage when printed by the caller',
    area: 'Pointers',
    causes:
      'The function returns the address of a local array. Its stack frame is released when it returns, and the next call overwrites it. GCC warns about this: "function returns address of local variable".',
    fix: 'Have the caller pass in a buffer and its size. A `static` buffer would survive the return, but it is shared by all callers and is not reentrant.',
  },
  {
    symptom: 'Comparison such as `if (len < sizeof(buf))` or `if (i >= 0)` behaves wrongly for negative or zero values',
    area: 'Types',
    causes:
      'One of two things. A signed value is being compared with an unsigned one, so it is converted to unsigned first and −1 becomes 4 294 967 295. Or an unsigned variable is being tested for being negative, which is never true.',
    fix: 'Keep sizes and indices in `size_t`. Build with `-Wextra` (it enables `-Wsign-compare` and `-Wtype-limits`), and resolve each warning by fixing the types. Adding a cast only silences it.',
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
