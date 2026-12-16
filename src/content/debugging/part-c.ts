// Debugging, part C: firmware files, extraction, static analysis and bootloader analysis.
// Tool output marked host-tested comes from examples/debugging/elfdemo, an x86-64 host ELF.
// Thumb and RISC-V listings are from this app's bundled synthetic images (tools/fwimages), built with clang.

import type { GlossaryTerm, Lesson, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const skills: Skill[] = [
  {
    id: 'dbg-elf-inspect',
    name: 'Inspect an ELF with readelf, objdump, nm and size, and convert it to bin, hex and S-record',
    track: 'hardware',
  },
  {
    id: 'dbg-fw-extract',
    name: 'Read firmware back from a board you own, identify an unknown chip, and state what locks that path in production',
    track: 'hardware',
  },
  {
    id: 'dbg-fw-triage',
    name: 'Triage a raw firmware image: load address, vector table, strings, constants and the reset handler',
    track: 'hardware',
  },
  {
    id: 'dbg-disasm-read',
    name: 'Read short Thumb and RISC-V disassembly well enough to find a compare, a loop and a register write',
    track: 'hardware',
  },
  {
    id: 'dbg-boot-analyse',
    name: 'Analyse a boot chain by stating what each stage checks, with what key, and what it does on failure',
    track: 'hardware',
  },
];

const lessons: Lesson[] = [
  // ------------------------------------------------------------------ 10
  {
    id: 'dbg-formats-elf',
    title: 'Firmware files: ELF, bin, hex and what is inside them',
    minutes: 60,
    summary:
      'What your build really leaves behind, and the binutils commands you use to take it apart. We try each one on an ELF you build yourself.',
    skills: ['dbg-elf-inspect'],
    blocks: [
      `## What a build produces

When you build firmware, you don't get one file. You get several, and they're different views of the same program.

Here's the kind of thing a single build can leave behind: \`firmware.elf\` (200 kB), \`firmware.bin\` (31 kB) and \`firmware.hex\` (88 kB). The flashing tool wants one of them and the debugger wants another. So which is which, and why are the sizes so different?

Those sizes raise a second question. Does this program fit a chip with 32 kB of flash? You can't read the answer from any of the three file sizes.

And a third. The linker may report a global variable "at 0x20000010", which is a RAM address. But RAM is empty at power-up, so the variable's initial value must have come from somewhere in flash. Where?

Once you know what each file contains, all three questions have answers. You'll know which file to hand to which tool and how much memory you're really using. Later, the same knowledge lets you read a file whose source you don't have.`,
      `## The file formats and what an ELF holds

### The formats you'll meet

Here are the formats side by side. Look at the "Addresses?" column first, because it explains most of the practical differences.

| Format | Contains | Addresses? | Used for |
|---|---|---|---|
| **ELF** (\`.elf\`, \`.out\`, \`.axf\`) | Code and data in named sections, where each must be loaded, entry point, symbol table, debug information | Yes | Debugging; the source of every other format |
| **Raw binary** (\`.bin\`) | Only the bytes that go into memory, in address order | **No** | Flashing at an address you supply; bootloader update images |
| **Intel HEX** (\`.hex\`) | The same bytes as text records, each with its address and a checksum | Yes | Programmers and vendor tools |
| **Motorola S-record** (\`.srec\`, \`.s19\`) | As Intel HEX, in a different text syntax | Yes | Programmers, especially in automotive |
| **Vendor containers** | A header understood by one boot ROM or bootloader, then segments, often a checksum or signature | Yes, in their own header | The ESP32 app image, signed update packages |

The one to be careful with is the \`.bin\`. It carries no address, so you have to know where it belongs. The code inside it was built to run at one particular place in memory. If you flash a correct \`.bin\` at the wrong offset, every absolute address inside it is wrong, and it crashes at once.

### Inside an ELF: two tables for two audiences

The ELF is the file every other format is made from, so it's worth opening up. It has a small header and then two different indexes into its contents. Why two? Because two different kinds of tool read the file, and they ask different questions.

- **Section headers** describe the file for the **linker and debugger**. They list the contents by name: \`.text\`, \`.rodata\`, \`.data\`, \`.bss\`, \`.symtab\`, \`.debug_info\` and so on.
- **Program headers**, also called **segments**, describe it for a **loader**. Each one says "copy this many bytes from this file offset to this memory address". A segment usually covers several sections. A flashing tool that accepts ELF uses these.

A few sections turn up in every firmware. For each one, ask whether it takes up space in flash, in RAM, or both:

| Section | Holds | In flash? | In RAM? |
|---|---|---|---|
| \`.text\` | Machine code | Yes | No |
| \`.rodata\` | Constants and string literals | Yes | No |
| \`.data\` | Initialised writable variables | Yes, as initial values | Yes, as the live copy |
| \`.bss\` | Zero-initialised writable variables | **No** | Yes |
| \`.isr_vector\` or similar | The vector table | Yes, at the start | No |

\`.data\` is the one with two homes, and it answers the question about the variable "at 0x20000010". A \`.data\` variable has to be writable, so it lives in RAM. It also starts with a value you chose, and that value has to survive power-off, so it's stored in flash.

Each of those two places has a name. The **run address** is where the code expects the variable to be, in RAM. You'll also see it called the **VMA** (virtual memory address). The **load address**, or **LMA** (load memory address), is where the initial value sits in flash. The startup code copies one to the other before \`main\` runs.

\`.bss\` is simpler. It has a size but no bytes in the file, because there's no point storing zeros. The startup code clears that RAM instead.

That gives us two sums:

- **flash used** = \`.text\` + \`.rodata\` + \`.data\` (+ vector table)
- **RAM used** = \`.data\` + \`.bss\` (+ stack and heap, which the ELF does not size for you)

### Symbols and DWARF

The sections so far are the program itself. The rest of the ELF is information about the program, kept for you and your tools.

The **symbol table** (\`.symtab\`) maps names to addresses and sizes. **DWARF** is the debug-information format: its sections (\`.debug_info\`, \`.debug_line\` and others) map addresses to source lines and describe types and where variables are kept.

Neither is loaded onto the chip. They make the ELF large, and they're what makes debugging possible. They also make reverse engineering easy. That's why you should keep a release ELF private, and why the image on the device has neither.`,
      {
        t: 'figure',
        caption:
          'Where each section of a firmware ELF ends up. Only .data appears on both sides: its initial values are stored in flash and copied to RAM before main runs. Proportions are illustrative.',
        svg: `<svg viewBox="0 0 680 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Flash and RAM side by side with the sections each one holds">
<defs><marker id="dbgc-f1-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<text x="150" y="26" text-anchor="middle" font-weight="600" fill="currentColor">Flash: load addresses (LMA)</text>
<text x="530" y="26" text-anchor="middle" font-weight="600" fill="currentColor">RAM: run addresses (VMA)</text>
<rect x="60" y="40" width="180" height="60" fill="var(--surface)" stroke="currentColor"/>
<text x="150" y="75" text-anchor="middle" fill="currentColor">vectors and .text</text>
<rect x="60" y="100" width="180" height="45" fill="var(--surface)" stroke="currentColor"/>
<text x="150" y="128" text-anchor="middle" fill="currentColor">.rodata (constants)</text>
<rect x="60" y="145" width="180" height="45" fill="var(--copper-soft)" stroke="currentColor"/>
<text x="150" y="173" text-anchor="middle" fill="currentColor">.data initial values</text>
<rect x="440" y="40" width="180" height="45" fill="var(--copper-soft)" stroke="currentColor"/>
<text x="530" y="68" text-anchor="middle" fill="currentColor">.data live copy</text>
<rect x="440" y="85" width="180" height="50" fill="var(--surface)" stroke="currentColor"/>
<text x="530" y="115" text-anchor="middle" fill="currentColor">.bss, set to zero</text>
<rect x="440" y="135" width="180" height="55" fill="none" stroke="currentColor" stroke-dasharray="5 4"/>
<text x="530" y="160" text-anchor="middle" fill="currentColor">stack and heap</text>
<text x="530" y="180" text-anchor="middle" font-size="13" fill="var(--muted)">not sized by the ELF</text>
<path d="M240,167 H330 V62 H434" fill="none" stroke="var(--copper)" stroke-width="2" marker-end="url(#dbgc-f1-arr)"/>
<text x="340" y="110" fill="currentColor">copied by</text>
<text x="340" y="128" fill="currentColor">startup code</text>
<text x="150" y="225" text-anchor="middle" fill="currentColor">flash = .text + .rodata + .data</text>
<text x="530" y="225" text-anchor="middle" fill="currentColor">RAM = .data + .bss + stack</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You need a 1024-byte lookup table that the code only ever reads. Which declaration costs 1024 bytes of flash and no RAM?',
            kind: 'code',
            choices: [
              {
                t: '`const uint8_t lut[1024] = { ... };`',
                ok: true,
                why: `A \`const\` object with an initialiser goes in \`.rodata\`. That lives in flash and is read from there, so no RAM copy is made.`,
              },
              {
                t: '`static uint8_t lut[1024] = { ... };`',
                why: `\`static\` changes the linkage, not the section. Without \`const\` the table is writable, so it goes in \`.data\`: stored in flash and copied to RAM, which costs both memories.`,
              },
              {
                t: '`uint8_t lut[1024];`',
                why: `With no initialiser the array goes to \`.bss\`. That costs RAM and no flash, and it starts as zeros, so it can't hold the table's values.`,
              },
            ],
          },
        ],
      },
      `## On real hardware: the toolchain prefixes

The commands in this lesson are GNU binutils. Your microcontroller isn't the same kind of processor as your PC, so you build with a cross-toolchain, and each cross-toolchain provides the same set of commands under a prefix:

| Target | Prefix | Example |
|---|---|---|
| Arm Cortex-M (MAX78000, MSPM0 with GCC) | \`arm-none-eabi-\` | \`arm-none-eabi-objdump\` |
| ESP32, ESP32-S3 (Xtensa) | \`xtensa-esp32-elf-\`, \`xtensa-esp32s3-elf-\` | \`xtensa-esp32-elf-readelf\` |
| ESP32-C3, C6 (RISC-V) | \`riscv32-esp-elf-\` | \`riscv32-esp-elf-nm\` |
| LLVM-based toolchains | \`llvm-\` | \`llvm-objdump\`, \`llvm-readelf\`; TI Arm Clang ships \`tiarmobjcopy\` and relatives |

Do you always need the prefixed tool? It depends on whether the tool has to understand machine code. \`readelf\` doesn't interpret machine code, so the host's plain \`readelf\` reads any ELF. \`objdump -d\` disassembles, so it must understand the instruction set. For that, use the prefixed one (or \`llvm-objdump\`, which handles many architectures in one binary).

The 2026 eCTF reference design builds with TI Arm Clang, not arm-none-eabi-gcc. The 2025 one builds with arm-none-eabi-gcc in a Docker image. The file formats and the ideas in this lesson are the same for both.`,
      {
        t: 'callout',
        kind: 'note',
        title: 'About the demonstration file',
        md: `The transcripts in this lesson are **real output** from \`examples/debugging/elfdemo/fw.elf\`, built in this project's environment with the host \`gcc\`.

Be clear about what that file is. It's an **x86-64 Linux executable**, not microcontroller firmware. It's freestanding (no C library, entry at \`_start\`) so that it's as small and as firmware-shaped as a host program can be. Its addresses (\`0x401000\`…) and page-sized gaps come from the host linker's defaults.

Use it to learn the tools. Then run the same commands, with the right prefix, on a real firmware ELF.`,
      },
      {
        t: 'code',
        lang: 'c',
        status: 'host-tested',
        caption:
          'examples/debugging/elfdemo/fw.c: the data definitions. There is one object for each section, so you can see where each kind of variable ends up. Built with gcc -std=c11 -Wall -Wextra -Og -g -ffreestanding -nostdlib -static (see the Makefile). When you run it, it prints the banner and exits with status 4.',
        code: String.raw`const char banner[] = FW_VERSION " (elf demo)\n";   /* .rodata */
static const uint8_t crc_seed = 0x5A;                /* folded into an instruction: no storage */

uint32_t boot_count = 3;                             /* .data  */
char device_key[] = "K3Y-0f-th3-d3m0";               /* .data  (demo secret) */

uint8_t rx_buffer[256];                              /* .bss   */
static uint32_t ticks;                               /* .bss   */`,
        explain: [
          {
            lines: '1',
            md: 'A `const` array with external linkage goes in `.rodata`. On a microcontroller it stays in flash and costs you no RAM.',
          },
          {
            lines: '2',
            md: 'A `static const` scalar that is only ever read never gets an address. The compiler puts the value straight into the instruction that uses it, `mov $0x5a`. You can see that in the disassembly further down.',
          },
          {
            lines: '4-5',
            md: 'These two are initialised and writable, so they go in `.data`. Their 20 bytes of initial values have to be stored in the image.',
          },
          {
            lines: '7-8',
            md: 'These have no initialiser, so they go in `.bss`. Together they take 260 bytes of RAM and zero bytes in the file.',
          },
        ],
      },
      `## Worked example: taking the ELF apart

Let's take \`fw.elf\` apart one tool at a time, starting from the outside and working in.

### The header: what is this file for?`,
      {
        t: 'code',
        lang: 'text',
        status: 'host-tested',
        caption: 'readelf -h fw.elf (trimmed). On firmware you would run arm-none-eabi-readelf -h firmware.elf.',
        code: String.raw`  Magic:   7f 45 4c 46 02 01 01 00 00 00 00 00 00 00 00 00
  Class:                             ELF64
  Data:                              2's complement, little endian
  Type:                              EXEC (Executable file)
  Machine:                           Advanced Micro Devices X86-64
  Entry point address:               0x401087
  Number of program headers:         5
  Number of section headers:         17`,
        explain: [
          {
            lines: '1',
            md: 'Every ELF starts with `7f 45 4c 46`. That is 0x7F followed by the letters E, L, F. The next two bytes say 64-bit (`02`) and little-endian (`01`).',
          },
          {
            lines: '2-5',
            md: 'These lines tell you what the file is built for. A Cortex-M ELF shows `ELF32`, `little endian` and `Machine: ARM`. An ESP32 ELF shows `Tensilica Xtensa Processor`, and an ESP32-C3 one shows `RISC-V`. If you are handed an unknown ELF, this is the quickest way to find out what it is for.',
          },
          {
            lines: '6',
            md: 'The entry point is where execution starts. Here it is the address of `_start`. In Cortex-M firmware it is the reset handler.',
          },
        ],
      },
      `### Sections and sizes: how much flash, how much RAM?

Next we list the sections that end up in memory, and then ask \`size\` to add them up.`,
      {
        t: 'code',
        lang: 'text',
        status: 'host-tested',
        caption: 'readelf -S -W fw.elf (the loadable sections only) and size fw.elf.',
        code: String.raw`  [Nr] Name              Type            Address          Off    Size   ES Flg Lk Inf Al
  [ 1] .text             PROGBITS        0000000000401000 001000 0000f4 00  AX  0   0  1
  [ 2] .rodata           PROGBITS        0000000000402000 002000 00002b 00   A  0   0 16
  [ 3] .data             PROGBITS        0000000000403030 002030 000014 00  WA  0   0 16
  [ 4] .bss              NOBITS          0000000000403060 002044 000108 00  WA  0   0 32

   text	   data	    bss	    dec	    hex	filename
    287	     20	    264	    571	    23b	fw.elf`,
        explain: [
          {
            lines: '2',
            md: '`.text` is 0xF4 = 244 bytes of code. Its flags are `AX`: allocated in memory, and executable.',
          },
          {
            lines: '3',
            md: '`.rodata` is 0x2B = 43 bytes. It has the `A` flag only, which makes it read-only data.',
          },
          {
            lines: '4',
            md: '`.data` is 0x14 = 20 bytes: 16 for the key string and 4 for `boot_count`. Its flags are `WA`, and the `W` means writable.',
          },
          {
            lines: '5',
            md: '`.bss` has type `NOBITS`. It has a size (0x108 = 264) and an address. But the next section starts at the same file offset, so `.bss` occupies nothing in the file.',
          },
          {
            lines: '7-8',
            md: '`size` adds the sections up the way a firmware engineer wants them. Its `text` column is code plus read-only data (244 + 43 = 287). So the flash you need is text + data = 307 bytes, and the RAM you need is data + bss = 284 bytes.',
          },
        ],
      },
      `### Segments: what a loader sees

That was the linker's and debugger's view. Now the other table, the one a loader or flashing tool reads.`,
      {
        t: 'code',
        lang: 'text',
        status: 'host-tested',
        caption: 'readelf -l -W fw.elf (trimmed).',
        code: String.raw`  Type           Offset   VirtAddr           PhysAddr           FileSiz  MemSiz   Flg Align
  LOAD           0x001000 0x0000000000401000 0x0000000000401000 0x0000f4 0x0000f4 R E 0x1000
  LOAD           0x002000 0x0000000000402000 0x0000000000402000 0x00002b 0x00002b R   0x1000
  LOAD           0x002030 0x0000000000403030 0x0000000000403030 0x000014 0x000138 RW  0x1000

 Section to Segment mapping:
   01     .text
   02     .rodata
   03     .data .bss`,
        explain: [
          {
            lines: '4',
            md: 'The writable segment has a `FileSiz` of 0x14 but a `MemSiz` of 0x138. The loader copies 20 bytes from the file and fills the rest with zeros. That difference is `.bss`.',
          },
          {
            lines: '1',
            md: '`VirtAddr` is the run address (VMA) and `PhysAddr` is the load address (LMA). Here the two are equal, because the host OS loads data straight to where it runs. Microcontroller firmware is different: its `.data` segment shows a RAM `VirtAddr` and a flash `PhysAddr`. You can see that in the bundled `demo` image in the inspector further down, which has `.data` at VMA `0x20000000` and its LMA in flash.',
          },
        ],
      },
      {
        t: 'check',
        questions: [
          {
            q: '`readelf -l` on your firmware shows a writable LOAD segment with `FileSiz 0x040` and `MemSiz 0x400`. How many bytes must the startup code clear to zero?',
            kind: 'arch',
            choices: [
              {
                t: '0x3C0 (960 bytes)',
                ok: true,
                why: `The first 0x40 bytes have stored initial values, which the startup code copies. The rest of the segment, 0x400 − 0x40 = 0x3C0, has no bytes in the file, and that is the part that gets zeroed.`,
              },
              {
                t: '0x400 (1024 bytes)',
                why: `That is the whole segment in memory. Its first 0x40 bytes hold copied initial values, and clearing them would wipe those values.`,
              },
              {
                t: '0x040 (64 bytes)',
                why: `0x40 is the part that does have bytes in the file. Those bytes are copied, not cleared.`,
              },
              {
                t: '0x440 (1088 bytes)',
                why: `Adding the two sizes counts the file bytes twice. MemSiz already includes them.`,
              },
            ],
          },
        ],
      },
      `### Symbols: what is at this address?

Sections tell you about regions. To find out which function or variable sits at one particular address, you ask \`nm\`, which prints the symbol table.`,
      {
        t: 'code',
        lang: 'text',
        status: 'host-tested',
        caption: 'nm -n fw.elf (sorted by address) and the largest objects from nm -S --size-sort fw.elf.',
        code: String.raw`0000000000401000 t sys3
000000000040100f t str_len
0000000000401021 T uart_puts
0000000000401041 T check_key
000000000040106d T checksum
0000000000401087 T _start
0000000000402010 R banner
0000000000403030 D device_key
0000000000403040 D boot_count
0000000000403060 B rx_buffer
0000000000403160 b ticks

0000000000401087 000000000000006d T _start
0000000000403060 0000000000000100 B rx_buffer`,
        explain: [
          {
            lines: '1-11',
            md: 'The letter tells you the section: `T` is text, `R` is read-only data, `D` is data and `B` is bss. Upper case means a global symbol and lower case means a file-local (`static`) one. Notice that `crc_seed` is missing. It has no storage, so there is nothing to list.',
          },
          {
            lines: '13-14',
            md: '`--size-sort` puts the biggest symbol last. On a real project this is how you find out what is using up your flash or RAM. Here `rx_buffer` is 0x100 = 256 bytes of RAM.',
          },
        ],
      },
      `### Disassembly: the code itself

Now that you know where \`checksum\` is, you can look at the instructions the compiler produced for it.`,
      {
        t: 'code',
        lang: 'text',
        status: 'host-tested',
        caption:
          'objdump -d -S fw.elf, the checksum function. These are x86-64 instructions, because this is a host ELF. On firmware you would see Thumb, Xtensa or RISC-V.',
        code: String.raw`000000000040106d <checksum>:
    uint8_t c = crc_seed;
  40106d:	b8 5a 00 00 00       	mov    $0x5a,%eax
    while (n--) c ^= *p++;
  401072:	eb 09                	jmp    40107d <checksum+0x10>
  401074:	32 07                	xor    (%rdi),%al
  401076:	48 89 d6             	mov    %rdx,%rsi
  401079:	48 8d 7f 01          	lea    0x1(%rdi),%rdi
  40107d:	48 8d 56 ff          	lea    -0x1(%rsi),%rdx
  401081:	48 85 f6             	test   %rsi,%rsi
  401084:	75 ee                	jne    401074 <checksum+0x7>`,
        explain: [
          {
            lines: '2-3',
            md: '`-S` mixes your source lines in with the instructions, using the DWARF line table to match them up. The constant 0x5A appears inside the instruction. This is where `crc_seed` went.',
          },
          {
            lines: '5-11',
            md: "Each line has three columns: the address, the instruction's bytes, and its mnemonic (the readable name of the instruction). The loop is the `jne` at 401084, which jumps backward to 401074.",
          },
        ],
      },
      `### Conversions and strings: making the other files

The ELF is the source of every other format. \`objcopy\` is the tool that does the converting. Once we have a \`.bin\`, we can also see how much a plain \`strings\` command pulls out of it.`,
      {
        t: 'code',
        lang: 'text',
        status: 'host-tested',
        caption:
          'objcopy converts the ELF to the three flat formats, and then we look at what is in them. This is real output, and the file sizes are from ls -l.',
        code: String.raw`$ objcopy -O binary fw.elf fw.bin      # 8260 bytes
$ objcopy -O ihex   fw.elf fw.hex
$ objcopy -O srec   fw.elf fw.srec
$ strip -o fw.stripped fw.elf           # about 12.8 kB -> 8.8 kB; nm: no symbols

$ strings -t x -n 6 fw.bin
   1010 bench-fw 1.4.2 (elf demo)
   2030 K3Y-0f-th3-d3m0

$ head -3 fw.hex ; grep 3040 fw.hex ; tail -2 fw.hex
:020000040040BA
:101000004889F84889F74889D64889CA0F05C3B87E
:1010100000000000EB044883C001803C070075F627
:043040000300000089
:040000050040108720
:00000001FF`,
        explain: [
          {
            lines: '1',
            md: 'Why is the `.bin` 8260 bytes when only 307 are real content? A `.bin` has no addresses, so it has to cover everything from the first loadable byte (0x401000) to the end of `.data` (0x403044) in one piece. That span is 0x2044 = 8260 bytes. `objcopy -O binary` fills the gaps between sections, with zeros by default. `--gap-fill 0xff` makes the gaps look like erased flash instead. A firmware linker script packs sections together, so a real `.bin` has little padding.',
          },
          {
            lines: '4',
            md: 'Stripping removes the symbols and the debug sections. The program still runs. Anything you read off a device is in this state.',
          },
          {
            lines: '6-8',
            md: '`strings` prints runs of printable bytes, each with its file offset. The demo "secret" is in plain view at offset 0x2030. Add the base and you get address 0x401000 + 0x2030 = 0x403030, which is the address `nm` gave for `device_key`.',
          },
          {
            lines: '11',
            md: 'This is an Intel HEX record of type 04. It says the upper 16 bits of the address are 0x0040 for the records that follow. Byte by byte: length 02, address 0000, type 04, data 0040, checksum BA.',
          },
          {
            lines: '12',
            md: 'Type 00 is a data record. It holds 0x10 bytes at offset 0x1000, and with the upper bits from the line before, that is address 0x00401000. The data begins 48 89 F8, the first bytes of `.text`.',
          },
          {
            lines: '14',
            md: 'Four bytes at 0x00403040: `03 00 00 00`. That is `boot_count = 3`, stored little-endian.',
          },
          {
            lines: '15-16',
            md: 'The type 05 record holds the entry point, 0x00401087. The type 01 record ends the file.',
          },
        ],
      },
      `### Checking a HEX record by hand

Every Intel HEX record ends in a checksum byte. It's chosen so that **all the bytes of the record sum to zero modulo 256**. That makes it something you can check with a pencil.

Let's try it on the first record, \`:020000040040BA\`. Add up every byte except the last:

\`0x02 + 0x00 + 0x00 + 0x04 + 0x00 + 0x40 = 0x46\`

Now add the checksum byte: \`0x46 + 0xBA = 0x100\`. The low byte of that is 0, so the record is good.

\`examples/debugging/ihex_check.c\` does this for every record. Run on the file above, it prints:`,
      {
        t: 'code',
        lang: 'text',
        status: 'host-tested',
        caption:
          'Output of ./ihex_check elfdemo/fw.hex. The three data runs are the three loadable sections you saw earlier.',
        code: String.raw`data 0x00401000..0x004010F3 (244 bytes)
data 0x00402000..0x0040202A (43 bytes)
entry point 0x00401087
data 0x00403030..0x00403043 (20 bytes)
307 data bytes, 0 bad record(s)`,
      },
      {
        t: 'worked',
        title: 'Checking a HEX record before you flash it',
        problem: `A HEX file for a board you own contains these two records, one after the other:

\`\`\`
:020000040800F2
:0400200078563412C8
\`\`\`

In this example the board's flash starts at \`0x0800_0000\`. Before you hand the file to a programmer, find the full address the second record writes to, the value it writes, and whether both records are intact.`,
        steps: [
          {
            ask: 'What does the first record set, and is it intact?',
            md: `Split it into fields: length \`02\`, address \`0000\`, type \`04\`, data \`0800\`, checksum \`F2\`. Type 04 sets the upper 16 bits of the address for the records that follow, so they all start from \`0x0800_0000\`.

Check it: 0x02 + 0x00 + 0x00 + 0x04 + 0x08 + 0x00 = 0x0E, and 0x0E + 0xF2 = 0x100. The low byte is 0, so the record is good.`,
          },
          {
            ask: "Where do the second record's bytes go?",
            md: `Its fields are length \`04\`, address \`0020\`, type \`00\` (data), data \`78 56 34 12\`, checksum \`C8\`. The full address is the upper part from the type 04 record plus this offset: 0x0800_0000 + 0x0020 = **0x0800_0020**. That is inside flash.`,
          },
          {
            ask: 'What 32-bit value do those four bytes make?',
            md: `Read them as a little-endian word, with the last byte most significant: **0x12345678**.`,
          },
          {
            ask: 'Is the second record intact?',
            md: `Add every byte before the checksum: 0x04 + 0x00 + 0x20 + 0x00 + 0x78 + 0x56 + 0x34 + 0x12 = 0x138. Add the checksum: 0x138 + 0xC8 = 0x200. The low byte is 0, so the record is as it was written.

Had the last two characters been \`C9\`, the total would be 0x201, and the record would be corrupt.`,
          },
        ],
        takeaway: `The second record writes 0x12345678 at 0x0800_0020, inside flash, and both records are intact. For any HEX file, apply each type 04 record to the offsets after it, confirm every address falls in memory the chip has, and let the checksum catch corruption. It can't catch a deliberate change, because anyone can recompute it.`,
      },
      `### The map file: the linker's own account

The ELF tools tell you what ended up where. They can't tell you *which object file* contributed some bytes, where padding went, or what was thrown away. For that you ask the linker itself.

The linker can write a fourth view of the program, the **map file**. With GCC you ask for it with \`-Wl,-Map=fw.map\`, and the demo's Makefile does this. It's the linker's own account of what it placed where. This excerpt is from the demo build (the object file's temporary name is shortened):

\`\`\`
.rodata         0x0000000000402000       0x2b
 .rodata.str1.1 0x0000000000402000        0x6 fw.o
 *fill*         0x0000000000402006        0xa
 .rodata        0x0000000000402010       0x1b fw.o
                0x0000000000402010                banner

.data           0x0000000000403030       0x14
 .data          0x0000000000403030       0x14 fw.o
                0x0000000000403030                device_key
                0x0000000000403040                boot_count
                0x0000000000403044                _edata = .
                0x0000000000403060                __bss_start = .

.bss            0x0000000000403060      0x108
 .bss           0x0000000000403060      0x104 fw.o
                0x0000000000403060                rx_buffer
 *fill*         0x0000000000403164        0x4
\`\`\`

Read it from the left margin inwards. The indentation tells you what kind of line you're looking at:

- A line starting in column 0 is an **output section**, with its address and total size.
- Indented lines are the **input sections** that went into it, each with the object file it came from.
- Lines indented further still are **global symbols**.

\`*fill*\` is alignment padding. Here ten bytes were spent so that \`banner\` could start on a 16-byte boundary.

\`_edata\` and \`__bss_start\` are symbols the linker script itself defines. In firmware, the startup code uses exactly such symbols as the limits of its copy loop and its zero loop. That's how it knows where \`.data\` ends and \`.bss\` begins.

Static symbols such as \`ticks\` don't appear in the map. For those, use \`nm\`.

On a firmware project the map has two more parts. It begins with a **memory configuration** table, which lists the \`FLASH\` and \`RAM\` regions from the linker script. It also has a list of **discarded input sections**. That list is where you look when a function you expected is missing, or when you want proof that \`--gc-sections\` removed dead code.

### The order of work on any ELF

You've now seen every tool. When you sit down with an ELF, use them in this order, so that each step narrows down what the next one has to look at:

1. \`readelf -h\`: what machine is it for, and what is the entry point?
2. \`size\`: does it fit? Flash = text + data, RAM = data + bss + stack.
3. \`readelf -S\`: which sections exist, at which run addresses, and which are \`NOBITS\`?
4. \`readelf -l\` (or \`objdump -h\`): for each loadable piece, compare the run address (VirtAddr/VMA) with the load address (PhysAddr/LMA). Where they differ, startup code must copy.
5. \`nm -n\` and \`nm -S --size-sort\`: what is at an address, and what is big?
6. The map file: which object file is responsible, where is padding, what was discarded?
7. \`objdump -d -S\` only for the one function you now know you care about.

### LMA and VMA, step by step

This is the idea people most often get wrong, so let's go through it with numbers. The figures are illustrative, for a Cortex-M part with flash at \`0x1000_0000\`:

\`\`\`
  Type  Offset   VirtAddr   PhysAddr   FileSiz MemSiz  Flg
  LOAD  0x010000 0x10000000 0x10000000 0x04a30 0x04a30 R E
  LOAD  0x020000 0x20000000 0x10004a30 0x00200 0x01400 RW
\`\`\`

The first segment is the code. It loads and runs at the same flash address, so there's nothing to explain. The second segment is the interesting one. Take it a step at a time:

- The second segment is \`.data\` plus \`.bss\`. Its **VirtAddr**, \`0x20000000\`, is in RAM. That's the address compiled code uses for these variables, and it's the address \`nm\` and the debugger show you.
- Its **PhysAddr**, \`0x10004a30\`, is in flash, directly after the code. That's where a flashing tool writes the \`0x200\` bytes of initial values.
- Now pick one variable. Say \`nm\` puts it at \`0x20000010\`. That's \`0x10\` bytes into the segment, so its initial value is stored \`0x10\` bytes into the flash copy: \`0x10004a30 + 0x10 = 0x10004a40\`. In a \`.bin\` whose first byte is \`0x10000000\`, that's offset \`0x4a40\`.
- \`MemSiz − FileSiz = 0x1200\` bytes have no stored value at all. That part is \`.bss\`, zeroed at run time.
- Nothing connects the two addresses except the startup code's copy loop. If you halt at the reset vector and read \`0x20000010\`, you see whatever was in RAM, not the initial value, because the copy hasn't happened yet.

One last comparison before we leave the demo files. A HEX file stores only the 307 real bytes and says where each run of them goes. That's the practical difference from a \`.bin\`: no padding, addresses included, and an integrity check on every record.

That check catches file corruption. It is not a security feature, because anyone can recompute it.`,
      `### The ESP32 application image

The table at the start of the lesson had a row for vendor containers. Here's the one you'll meet on this course's boards.

Espressif chips don't boot a raw binary. The build converts the ELF into an **image** that the ROM and second-stage bootloader understand. ESP-IDF v6.1 defines its layout in \`esp_app_format.h\`:

| File offset | Field | Meaning |
|---|---|---|
| 0 | \`magic\` | Always \`0xE9\` |
| 1 | \`segment_count\` | Number of segments that follow (at most 16) |
| 2 | \`spi_mode\` | Flash read mode |
| 3 | \`spi_speed\` (low 4 bits), \`spi_size\` (high 4 bits) | Flash frequency and chip size codes |
| 4 to 7 | \`entry_addr\` | Entry address, little-endian |
| 8 to 23 | extended header | WP pin, pin drive settings, chip ID, chip revision limits, and \`hash_appended\` in the last byte |

So the header is 24 bytes. What comes after it?

Each segment has an 8-byte header of its own (\`load_addr\`, \`data_len\`), followed by its data. That means the first segment's data begins at file offset \`0x18 + 8\`: 24 bytes of image header, then 8 bytes of segment header.

After the last segment comes a single checksum byte, placed so that the image is padded to a 16-byte boundary. If \`hash_appended\` is 1, a 32-byte SHA-256 of everything before it follows. Both of these detect corruption only. With secure boot, a signature block follows as well.

For real work, don't decode this by hand. Use the tool that defines the format: \`esptool --chip esp32 image-info build/app.bin\` prints the header fields and the segment table. That's the spelling of esptool v5, which ESP-IDF v6.1 documents. esptool v4 and earlier were invoked as \`esptool.py image_info\`. Check \`esptool --help\` on your installation.`,
      {
        t: 'check',
        questions: [
          {
            q: "An ESP32 image's first segment header says `data_len` is 0x100. At what file offset does the second segment header start?",
            kind: 'arch',
            choices: [
              {
                t: '0x120',
                ok: true,
                why: `The first segment's data starts at 0x18 + 8 = 0x20 and runs for 0x100 bytes, so the next 8-byte segment header begins at 0x20 + 0x100 = 0x120.`,
              },
              {
                t: '0x118',
                why: `This adds the data length to the end of the 24-byte image header and leaves out the first segment's own 8-byte header.`,
              },
              {
                t: '0x100',
                why: `\`data_len\` counts only the segment's data. The image header and the first segment header come before it.`,
              },
              {
                t: '0x128',
                why: `This counts a segment header twice. The 0x20 where the data starts already includes the first segment's header.`,
              },
            ],
          },
        ],
      },
      {
        t: 'predict',
        q: 'You add `static uint8_t log_buffer[4096];` (no initialiser) to a firmware project and rebuild. How do the sizes of `firmware.bin` and of RAM usage change?',
        choices: [
          {
            t: 'Both grow by about 4096 bytes, because every variable needs storage in the image',
            why: "This assumes every variable needs bytes in the image. Storage that starts out as zeros doesn't: the file only records how big it is.",
          },
          {
            t: 'The .bin is essentially unchanged; RAM use grows by 4096 bytes',
            ok: true,
            why: 'With no initialiser, the array goes to .bss, and .bss has no contents in the file. The startup code zeroes that RAM at boot.',
          },
          {
            t: 'The .bin grows by 4096 bytes; RAM use is unchanged',
            why: "That's how a large `const` table would behave, because it lives in flash. This array is writable, so it has to live in RAM.",
          },
        ],
        reveal: `Now change it to \`static uint8_t log_buffer[4096] = {1};\` and think about what happens.

A single nonzero initialiser moves the whole array to \`.data\`. The image grows by 4096 bytes of initial values, and those bytes are copied to RAM at every boot. On a part with 32 kB of flash, that's a costly typo.

Run \`size\` before and after and you'll see it immediately.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: "Reading flash usage from the ELF's file size",
        md: `Most of an ELF's size on disk is debug information, so the file size says nothing about what goes on the chip.

The demo shows how far apart the two numbers can be. The demo ELF is about 12.8 kB, and it contains 307 bytes of loadable content. (The exact file size varies by a few dozen bytes with the build directory, because the debug information records that directory.)

Use \`size\` instead, or \`size -A\` for a per-section list. Then make two comparisons against the linker script: \`text + data\` against the flash region, and \`data + bss\` plus stack against the RAM region.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Which file do I give to which tool?',
        md: `This is the question from the start of the lesson, and now you can answer it.\n\n- **Debugger**: the ELF, always. It's the only file with symbols and line numbers.\n- **Flashing through a debug probe**: ELF or HEX. Both carry addresses, so the tool can't put the bytes in the wrong place.\n- **A bootloader's update protocol**: whatever that bootloader defines. Usually that's a \`.bin\` or a vendor image, at an address the protocol fixes. The eCTF flows for 2024 to 2026 produce a \`.bin\` for the competition bootloader.\n- **Release archive**: keep the ELF that matches every binary you ship. Without it you can't decode a crash address that comes back from the field.`,
      },
      {
        t: 'worked',
        title: 'Flashing a .bin without overwriting the bootloader',
        problem: `On a development board you own, a bootloader of yours occupies \`0x0000\` to \`0x5FFF\`, and your application is linked to run behind it. Your flashing tool takes a \`.bin\` and a start address. \`readelf -l app.elf\` shows the first LOAD segment at PhysAddr \`0x00006000\`, and \`app.bin\` is 0x3A20 bytes long. Which address do you give the tool, and how do you check that the write stays clear of the bootloader?`,
        steps: [
          {
            ask: 'Where does the first byte of the .bin belong?',
            md: `A \`.bin\` made by \`objcopy\` starts at the lowest load address in the ELF, so its first byte belongs at the first LOAD segment's PhysAddr: **0x6000**. That is the address to give the tool.`,
          },
          {
            ask: 'Which bytes of flash will the write cover?',
            md: `From 0x6000 to 0x6000 + 0x3A20 − 1 = **0x9A1F**.`,
          },
          {
            ask: 'Does that range touch the bootloader?',
            md: `The bootloader ends at 0x5FFF and the write starts at 0x6000, so they don't overlap. Flash is erased in whole sectors, so also confirm in the datasheet that 0x6000 starts a sector on your chip. Otherwise the erase before the write could reach back into the bootloader's last sector.`,
          },
          {
            ask: 'What would have happened if you had typed 0 as the address?',
            md: `The same 0x3A20 bytes would land on 0x0000 to 0x3A1F, on top of the bootloader. At the next reset the chip would start from your application's bytes as if they were the bootloader, and every absolute address in them would be wrong. To recover you would need another way in, such as the debug port.`,
          },
          {
            md: `The safer habit is to flash the ELF or the HEX file when the tool accepts them. They carry their own addresses, so the tool can't place the bytes at the wrong offset.`,
          },
        ],
        takeaway: `Give the tool 0x6000. The write covers 0x6000 to 0x9A1F and leaves the bootloader alone. Whenever a file carries no address, take the address from the ELF's program headers and check the whole range against what must not be touched before you write.`,
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Before you flash a file',
        md: `Writing flash replaces what was there. A wrong offset can overwrite a bootloader, or a configuration area your board needs in order to start.

- Prefer the ELF or HEX file. They carry addresses, so the tool can't misplace the bytes.
- With a \`.bin\`, take the address from \`readelf -l\` and check the whole range against the memory map before you write.
- Back up what is on the board first (the next lesson shows how), and keep the ELF that matches every image you flash.
- Try any new flashing step on a development board before you use it on one you can't afford to lose.`,
      },
      {
        t: 'widget',
        name: 'firmware-inspector',
        props: { image: 'demo' },
        caption:
          'This is a synthetic Cortex-M0+ firmware with its ELF available. Use it to find where the initial value of a .data variable is stored in flash, and to work out how many bytes of the .bin belong to .bss.',
      },
      {
        t: 'exercise',
        prompt: `In a firmware ELF, \`size\` reports \`text 18432, data 512, bss 3072\`. The linker script reserves 1024 bytes for the stack and there is no heap. (a) How many bytes of flash does the image need? (b) How many bytes of RAM? Enter the **RAM** figure.`,
        hints: [
          'Start by sorting the three columns. Which of them describe bytes that have to exist in the image, and which describe memory that only needs to exist while the program runs?',
          'One column gets counted in both memories. Which one has an initial value that has to be stored somewhere and also a live copy that has to be writable?',
          'Here is the method: flash = text + data. RAM = data + bss, plus anything the linker script reserves that `size` does not report.',
        ],
        answer: { type: 'number', value: 4608, tol: 0, unit: 'bytes' },
        solution: `(a) Flash holds the code, the constants and the initial values, so flash = text + data = 18432 + 512 = 18,944 bytes.

(b) RAM holds the working copies of the variables, plus the stack that \`size\` doesn't report: RAM = data + bss + stack = 512 + 3072 + 1024 = **4608 bytes**.

\`.data\` is counted in both sums because it exists twice: the initial values in flash and the working copy in RAM.`,
      },
      `## Harder application: what a stranger learns from each file

So far you've looked at these files as their owner. Now look at them as someone who has only downloaded them.

Here's the situation: a firmware update is about to be published on a website. For each artefact, list what someone who downloads it can learn. Then decide what you would publish.

| Artefact | What it reveals |
|---|---|
| Unstripped ELF with DWARF | Everything short of comments: function and variable names, types, structure layouts, file names and line numbers |
| Stripped ELF | Section layout, load addresses, entry point, all code and data. No names |
| \`.bin\` or \`.hex\` | All code and data. The load address must be inferred, which the next lessons show takes minutes |
| Encrypted update package | Nothing directly, *if* the key is not in an earlier unencrypted release and cannot be read from a device |

The conclusion is that **stripping and raw formats are not protection**. They take away convenience and leave all the information. You saw that earlier: one command found every string and constant in \`fw.bin\`.

So what do you do with something that must stay secret? There are two options. Either it isn't in the image in recoverable form, or the image is encrypted with a key that is itself protected by hardware.

Checking your own release is the same exercise from the other side. Run \`strings\` and a hex viewer over the file you're about to publish, and look for anything you wouldn't want read.`,
      {
        t: 'refs',
        items: [
          { title: 'esptool (image format, image-info, elf2image)', url: 'https://github.com/espressif/esptool' },
          {
            title: 'ESP-IDF v6.1: esp_app_format.h (image and segment headers)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/components/bootloader_support/include/esp_app_format.h',
          },
          {
            title: 'eCTF 2025 reference design Dockerfile (arm-none-eabi-gcc, gdb-multiarch)',
            url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example/blob/master/decoder/Dockerfile',
          },
          {
            title: 'eCTF 2026 reference design Dockerfile (TI Arm Clang)',
            url: 'https://github.com/ectfmitre/2026-ectf-insecure-example/blob/release/firmware/Dockerfile',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A .bin file is flashed 0x1000 bytes later than the address it was linked for. Why does it crash immediately?',
        kind: 'arch',
        choices: [
          {
            t: 'Absolute addresses inside it still refer to the originally linked location',
            ok: true,
            why: `The code was linked to run at one place, and its absolute addresses say so. A raw binary carries no relocation information, so nothing can adjust those addresses for the new position.`,
          },
          {
            t: 'The checksum stored in the .bin no longer matches its new position',
            why: `A raw binary has no checksum of its own. If there's an integrity check at all, it comes from a container or bootloader around the binary.`,
          },
          {
            t: 'Flash cannot be written at offsets that are not sector boundaries',
            why: `0x1000 is commonly a sector boundary, and the write itself succeeds. The trouble starts afterwards, when the code runs while believing it's somewhere else.`,
          },
        ],
      },
      {
        q: 'Which ELF table does a flashing tool use to decide which bytes go where?',
        kind: 'concept',
        choices: [
          {
            t: 'The program headers (segments)',
            ok: true,
            why: `Each LOAD segment gives a file offset, a size and a load address. Those three things are exactly what a loader needs to copy bytes into place.`,
          },
          {
            t: 'The symbol table, which gives every address',
            why: `Symbols name addresses for people and debuggers. You can tell a loader doesn't need them, because a stripped ELF with no symbols still loads correctly.`,
          },
          {
            t: 'The DWARF line table, which maps bytes to lines',
            why: `That table maps addresses to source lines for the debugger. It plays no part in loading.`,
          },
        ],
      },
      {
        q: '`size` reports text 40000, data 1000, bss 6000 for a chip with 64 kB flash and 8 kB RAM, with a 2 kB stack. Does it fit?',
        kind: 'arch',
        choices: [
          {
            t: 'Flash yes (41,000 bytes), RAM no (9,000 bytes needed of 8,192)',
            ok: true,
            why: `Flash holds text plus data, and that fits. RAM has to hold data, bss and the stack: 1000 + 6000 + 2000 is more than 8192.`,
          },
          {
            t: 'Both fit, because 40000 + 1000 + 6000 is under 64 kB',
            why: `This adds everything into one pool. Flash and RAM are separate memories, and each has its own limit.`,
          },
          {
            t: 'Flash no (47,000 bytes with bss), RAM yes (7,000 bytes)',
            why: `Flash holds text plus data. That's 41,000 bytes, well inside 64 kB. bss doesn't occupy flash at all.`,
          },
        ],
      },
      {
        q: 'In `nm` output a symbol is listed as `b ticks`. What does that tell you?',
        kind: 'code',
        choices: [
          {
            t: 'A file-local (static) variable in .bss',
            ok: true,
            why: `The letter carries two facts. B or b means the bss section, and lower case means local binding.`,
          },
          {
            t: 'A function in a boot section, with local binding',
            why: `Functions appear with T or t, for the text section. The letter b refers to zero-initialised data.`,
          },
          {
            t: 'A byte-sized constant in read-only data',
            why: `The letter tells you the section and the linkage. It says nothing about the type or width. To see sizes, add -S.`,
          },
        ],
      },
      {
        q: 'A global is defined as `uint32_t period_ms = 250;`. You connect a debugger, run `monitor reset halt` and `print period_ms`. It shows 0, or a leftover value. The build and flash are correct. Why?',
        kind: 'arch',
        choices: [
          {
            t: 'It lives in RAM, and the startup code has not copied its initial value yet',
            ok: true,
            why: `The debugger reads the run address (VMA), which is in RAM. At the reset vector that RAM hasn't been initialised yet, so the 250 is still only at the load address in flash.`,
          },
          {
            t: 'The debugger reads the load address in flash, where initial values are stored in compressed form',
            why: `GDB uses the symbol's run address, which is in RAM. And objcopy stores initial values as plain bytes, so if you did read the flash copy, it would show 250.`,
          },
          {
            t: 'Initialised globals are placed in .bss, which a reset clears to zero before the core is halted',
            why: `A nonzero initialiser puts the variable in .data, not .bss. A reset doesn't clear RAM either. The startup code does that, later.`,
          },
          {
            t: 'The ELF given to GDB must be stale, because a correct ELF always shows the initial value',
            why: `The ELF gives GDB the address and the type, never the value. Values always come from the target's memory, and at this moment that memory hasn't been set up.`,
          },
        ],
      },
      {
        q: 'What does the Intel HEX checksum protect against?',
        kind: 'security',
        choices: [
          {
            t: 'Accidental corruption of a record in storage or transfer',
            ok: true,
            why: `It's a simple sum that anyone can recompute. So it catches mistakes, but it offers no resistance to a deliberate change.`,
          },
          {
            t: 'Someone modifying the firmware on purpose before it is flashed',
            why: `An attacker changes the data and recalculates the sum in the same step. To prove where firmware came from, you need a keyed MAC or a signature.`,
          },
          {
            t: 'Flashing the file to the wrong chip or the wrong address',
            why: `The checksum covers only the record's own bytes. It knows nothing about the device you're flashing.`,
          },
        ],
      },
      {
        q: 'You run `strings` on your release .bin and see an API token. Stripping the ELF before conversion would have:',
        kind: 'security',
        choices: [
          {
            t: 'Made no difference: the token is data, not a symbol',
            ok: true,
            why: `Stripping removes names and debug information. The program's constants are part of what has to be loaded, so they stay in every format.`,
          },
          {
            t: 'Removed it, because strip deletes every string in the file',
            why: `strip deletes the string *tables* that hold symbol names. String literals that the code uses are program data, and strip leaves them alone.`,
          },
          {
            t: 'Encrypted it, because stripped sections are stored scrambled',
            why: `No binutils conversion encrypts anything. The bytes are copied as they are.`,
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 11
  {
    id: 'dbg-extraction',
    title: 'Identifying a chip and reading its firmware back',
    minutes: 50,
    summary:
      'You start from the markings on a chip and get to its datasheet, then read the flash from a board you own. Then we look at the locks that stop other people doing the same to your product.',
    skills: ['dbg-fw-extract'],
    blocks: [
      `## Why identify a chip and read its firmware back

Suppose you have a board you own and no source code for what's running on it. That happens more often than you'd think: you inherit a project, the build machine has died, or the board is a commercial gadget you bought and want to understand.

To understand a board like that, you need two things. You have to find out **what the chips are**, and you have to get **the bytes out of the flash**.

Those same two steps are the first thing an attacker does to your product. So this lesson has two halves that mirror each other: how it's done, and what you do about it as the designer.`,
      {
        t: 'callout',
        kind: 'security',
        md: `Read firmware only from hardware you own or are authorised to assess.

Circumventing a manufacturer's readout protection can be unlawful, depending on jurisdiction and purpose, and it is not what this course teaches. Everything in this lesson uses the vendor's own documented tools on an unlocked device, or this app's bundled synthetic images.`,
      },
      `## How to identify an unknown chip

### Start by reading the package

The first evidence is printed on the chip itself. The marking on top usually has three or four lines:

- a **logo** or manufacturer name;
- the **part number**, sometimes abbreviated on small packages;
- a **date code**, commonly four digits \`YYWW\` (year and week);
- a **lot or trace code**.

Laser marking is shallow, so use a magnifier and shine a light from a low angle. Then search for the part number together with the word "datasheet".

While you're looking, record two more things: the **package** type (QFN, QFP, BGA, SOIC) and the **pin count**. One part number often comes in several variants, and these two facts narrow down which one you have.

Very small packages don't have room for a part number. They carry a two-character or three-character **marking code** in its place. The datasheet has a "marking" or "ordering information" table that maps codes to parts, and that table is the only reliable decoder.

### Confirm the marking with measurements

A marking is a claim, and you should check it before you trust the datasheet it leads you to. The datasheet's pinout gives you something to check against:

- With the board **off**, use your multimeter's continuity mode to see which pins connect to ground and which to the supply rail. They should match the datasheet's VSS and VDD pins.
- Look at what is attached to the chip. Is there a crystal on the oscillator pins, a USB connector on the USB pins, the debug header on the SWD pins?
- If you can attach a debug probe, the **IDCODE/DPIDR** and the core's CPUID register (from the previous lessons) identify the core independently of the marking.

If something doesn't match, there are three explanations: you have the wrong datasheet, the chip is a different variant, or it's a remarked part.

### What to do when the marking is gone

Some products have the marking sanded or lasered off. That removes one piece of evidence and leaves the rest: the package and pin count, which pins are power and ground, the crystal's frequency, the external flash chip, what the boot log prints, and the debug port's ID.

Treat each of those as a filter. Any one of them leaves many candidates, but together they usually leave very few.

### External memory is a separate chip

So far we've been identifying the processor. Look near it for an 8-pin SOIC or small WSON package. That's often **SPI NOR flash**, a separate memory chip that holds the firmware.

You identify it the same way, by its markings. You can also ask it electrically. The standard JEDEC "read ID" command (\`0x9F\`) returns a manufacturer byte, a memory-type byte and a capacity byte. Tools such as esptool's \`flash-id\` command send it and print the answer for you.

The original ESP32 keeps its firmware in a chip like this, inside the module's metal can.`,
      {
        t: 'check',
        questions: [
          {
            q: "A chip's marking leads you to a datasheet that lists the part as 48-pin, but the package on your board has 32 pins. What should you conclude before you probe anything?",
            kind: 'circuit',
            choices: [
              {
                t: 'The pinout you have does not describe this chip',
                ok: true,
                why: `One part number often comes in several package variants, and a different pin count means a different pinout. Until you find the variant that matches, any pin number from that page could be wrong.`,
              },
              {
                t: 'The extra 16 pins are unused, so the first 32 still match',
                why: `Pin numbering is set per package. A smaller package isn't the larger one with pins cut off, so the positions don't line up.`,
              },
              {
                t: 'The marking is false, so the chip has to be a counterfeit',
                why: `A remarked part is one possible explanation, but a different variant of the same family is at least as likely. You need more evidence, such as the power pins or the debug ID, before deciding.`,
              },
            ],
          },
        ],
      },
      `## Three ways firmware leaves a board

Now that you know what the chips are, how do the bytes come out? There are three paths.

| Path | Uses | Needs |
|---|---|---|
| **The bootloader** | The chip's ROM or factory serial bootloader has a "read memory" command | A UART or USB connection and the boot-mode pin or sequence |
| **The debug port** | SWD or JTAG reads flash as ordinary memory | A probe, and debug access not disabled |
| **The memory chip itself** | An external flash chip is read directly over SPI, in circuit or desoldered | A flash reader or clip; the processor held in reset so it does not drive the bus |

None of these is exotic. All three are ordinary engineering operations with vendor support. Each one also has a corresponding lock, and we'll come to the locks in the second half of the lesson.`,
      {
        t: 'figure',
        caption:
          'The three read-back paths from the table, each with the kind of lock that closes it. A lock on one path does nothing for the other two.',
        svg: `<svg viewBox="0 0 720 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Three rows: debug probe, serial adapter and flash clip, each leading to what it talks to and the lock that closes it">
<defs><marker id="dbgc-f2-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<text x="110" y="24" text-anchor="middle" font-weight="600" fill="currentColor">What you connect</text>
<text x="355" y="24" text-anchor="middle" font-weight="600" fill="currentColor">What it talks to</text>
<text x="610" y="24" text-anchor="middle" font-weight="600" fill="currentColor">What closes it</text>
<rect x="20" y="40" width="180" height="64" rx="4" fill="var(--surface)" stroke="currentColor"/>
<text x="110" y="77" text-anchor="middle" fill="currentColor">Debug probe</text>
<rect x="240" y="40" width="230" height="64" rx="4" fill="var(--surface)" stroke="currentColor"/>
<text x="355" y="68" text-anchor="middle" fill="currentColor">SWD or JTAG port</text>
<text x="355" y="88" text-anchor="middle" font-size="13" fill="var(--muted)">reads flash as memory</text>
<rect x="510" y="40" width="200" height="64" rx="4" fill="var(--ok-soft)" stroke="var(--ok)"/>
<text x="610" y="68" text-anchor="middle" fill="currentColor">disable debug, or</text>
<text x="610" y="88" text-anchor="middle" fill="currentColor">require a password</text>
<line x1="200" y1="72" x2="236" y2="72" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f2-arr)"/>
<line x1="470" y1="72" x2="506" y2="72" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f2-arr)"/>
<rect x="20" y="130" width="180" height="64" rx="4" fill="var(--surface)" stroke="currentColor"/>
<text x="110" y="167" text-anchor="middle" fill="currentColor">UART or USB adapter</text>
<rect x="240" y="130" width="230" height="64" rx="4" fill="var(--surface)" stroke="currentColor"/>
<text x="355" y="158" text-anchor="middle" fill="currentColor">ROM or serial bootloader</text>
<text x="355" y="178" text-anchor="middle" font-size="13" fill="var(--muted)">its read command</text>
<rect x="510" y="130" width="200" height="64" rx="4" fill="var(--ok-soft)" stroke="var(--ok)"/>
<text x="610" y="158" text-anchor="middle" fill="currentColor">disable or restrict it,</text>
<text x="610" y="178" text-anchor="middle" fill="currentColor">or require a password</text>
<line x1="200" y1="162" x2="236" y2="162" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f2-arr)"/>
<line x1="470" y1="162" x2="506" y2="162" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f2-arr)"/>
<rect x="20" y="220" width="180" height="64" rx="4" fill="var(--surface)" stroke="currentColor"/>
<text x="110" y="257" text-anchor="middle" fill="currentColor">Flash reader and clip</text>
<rect x="240" y="220" width="230" height="64" rx="4" fill="var(--surface)" stroke="currentColor"/>
<text x="355" y="248" text-anchor="middle" fill="currentColor">External SPI flash chip</text>
<text x="355" y="268" text-anchor="middle" font-size="13" fill="var(--muted)">bypasses the processor</text>
<rect x="510" y="220" width="200" height="64" rx="4" fill="var(--ok-soft)" stroke="var(--ok)"/>
<text x="610" y="248" text-anchor="middle" fill="currentColor">encrypt what is stored,</text>
<text x="610" y="268" text-anchor="middle" fill="currentColor">keep the key in the chip</text>
<line x1="200" y1="252" x2="236" y2="252" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f2-arr)"/>
<line x1="470" y1="252" x2="506" y2="252" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f2-arr)"/>
</svg>`,
      },
      `## On real hardware: reading back your own board

Let's take the three paths in turn, on the course's boards.

### ESP32 family: the ROM bootloader

Espressif's ROM bootloader implements flash read and write over UART (and over USB on chips with the USB Serial/JTAG controller). \`esptool\` is the program that drives it. This isn't a special back door: it's the same path \`idf.py flash\` uses.`,
      {
        t: 'code',
        lang: 'sh',
        status: 'reviewed',
        caption:
          'Backing up an ESP32 board you own. The spelling is that of esptool v5, as used throughout the ESP-IDF v6.1 documentation (esptool, with hyphenated commands). In esptool v4 and earlier the commands were esptool.py flash_id, read_flash and image_info. These commands were not run on a board here, so check esptool --help on your installation.',
        code: String.raw`esptool --port /dev/ttyUSB0 flash-id                       # manufacturer, device, detected size
esptool --port /dev/ttyUSB0 read-flash 0 0x400000 full.bin  # whole 4 MB chip
esptool --port /dev/ttyUSB0 read-flash 0x8000 0x1000 ptable.bin
esptool --chip esp32 image-info full_app.bin               # header and segments of an app image`,
        explain: [
          {
            lines: '1',
            md: 'This sends the JEDEC ID command to the SPI flash through the ROM loader and reports the size of the chip. Use the size it reports in the next command. The 0x400000 there assumes 4 MB.',
          },
          {
            lines: '2',
            md: 'This reads from offset 0, for the length you give, into a file. Note that the offsets are flash offsets, not CPU addresses.',
          },
          {
            lines: '3',
            md: 'This reads the partition table on its own. It is at its default offset, 0x8000, and occupies one 0x1000 sector. Its entries tell you where the bootloader, application and data partitions are.',
          },
          {
            lines: '4',
            md: 'You run this on an application image that you have cut out of the dump, at the offset the partition table gives (0x10000 for the default factory app).',
          },
        ],
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You planned `read-flash 0 0x400000 full.bin`, but `flash-id` reports a 2 MB chip. Which command backs up the whole chip?',
            kind: 'code',
            choices: [
              {
                t: '`esptool read-flash 0 0x200000 full.bin`',
                ok: true,
                why: `2 MB is 0x200000 bytes. Starting at offset 0 with that length reads every byte of this chip and nothing beyond it.`,
              },
              {
                t: '`esptool read-flash 0 0x400000 full.bin`',
                why: `This length assumes a 4 MB chip. Asking for more than the chip holds gives you a file that doesn't match the chip, if the read succeeds at all.`,
              },
              {
                t: '`esptool read-flash 0x1000 0x200000 full.bin`',
                why: `Starting at 0x1000 skips the first 4 kB, and the length then runs past the end of a 2 MB chip.`,
              },
              {
                t: '`esptool write-flash 0 full.bin`',
                why: `This is a write. It would replace the chip's contents with whatever is in the file, which is the opposite of a backup.`,
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Reading without writing',
        md: `The ROM bootloader that answers \`read-flash\` also writes and erases flash, and it carries out whatever command you type.

- Before you press Enter, check that the command is a read. A \`write-flash\` or \`erase-flash\` sent by mistake destroys firmware you may have no other copy of.
- Use the size \`flash-id\` reports, not the size you expected.
- Read the whole chip first and make that file read-only (\`chmod a-w full.bin\`). Every later experiment starts from a copy of it.`,
      },
      `To find your way around the dump, you need to know where things sit by default. The second-stage bootloader is at offset \`0x1000\` on the original ESP32 and at \`0x0\` on the ESP32-S3, C3 and C6. The partition table defaults to \`0x8000\` and the factory application to \`0x10000\`.

### Cortex-M parts: the debug port

On an unlocked MAX78000 or MSPM0L2228 there's nothing special about flash from the debug port's point of view. It reads like any other memory. With OpenOCD running (as in the previous lessons):

\`\`\`
> reset halt
> dump_image max78000_flash.bin 0x10000000 0x80000     # MAX78000: 512 KB at 0x1000_0000
> dump_image mspm0_flash.bin    0x00000000 0x40000     # MSPM0L2228: 256 KB at 0x0000_0000
\`\`\`

The debug port isn't the only way into an MSPM0. TI's UniFlash is the vendor's programming tool for the family. There's also a second path built into the chip: the MSPM0 ROM **bootstrap loader (BSL)**, a serial bootloader with its own configuration block in **NONMAIN**, the MSPM0's configuration memory.

Here's what the documents say about the BSL. It talks over UART or I2C. It's enabled by default and can be disabled in NONMAIN. It's always protected by a 256-bit password. It's started in one of three ways: by the BSL-invoke pin at boot, automatically on a blank device, or from software (datasheet SLASF94A, section 8.34; TRM SLAU847F, section 1.4.3).

Which read-back commands UniFlash and the BSL offer once you're past those locks is not something this project has verified. Check TI's UniFlash and BSL documentation.

The eCTF boards add one more layer. On the boards for 2024 to 2026, a MITRE-provided bootloader occupies the start of flash, and team firmware is installed through it. On the MAX78000 it occupies \`0x1000_0000\` to \`0x1000_DFFF\`. In the 2026 MSPM0 layout it occupies \`0x0000_0000\` to \`0x0000_5FFF\`.

What that bootloader permits in each competition phase is set by that year's rules. For 2026 the rules say that attack-phase boards carry a keyed secure bootloader that loads encrypted \`.prot\` images, and that it can be removed by a UniFlash factory reset, which is irreversible. For 2025 they say the secure bootloader on attack boards "disables debug functionality". How those bootloaders protect images internally is not published.

### An external SPI flash chip

The third path goes around the processor. If the firmware is in a separate flash chip on a board you own, a flash programmer with a test clip can read the chip in place. The open-source \`flashrom\` tool supports many such programmers.

Two conditions have to hold. The processor must be held in reset, so that two masters don't fight over the bus. And the clip's supply must not back-power the board.

Because this path bypasses the processor entirely, nothing the firmware does can prevent it. That's why it matters so much for security.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Clipping onto a flash chip',
        md: `A clip puts a second master on a bus the board's processor normally drives, and it can power the chip from your programmer.

- Hold the processor in reset before you read, so two masters never drive the bus at once.
- Check the flash chip's supply voltage in its datasheet, and set the programmer to match before you attach the clip.
- Make sure the clip's supply can't back-power the rest of the board. Your programmer's documentation says how it expects the board to be powered.
- Only read. The same programmer and \`flashrom\` can also erase and write the chip.`,
      },
      {
        t: 'worked',
        title: 'Backing up a MAX78000 before you change anything',
        problem: `You own a MAX78000 board with an unlocked debug port, and you're about to try a new configuration on it. Plan a backup of its 512 KB of flash at \`0x1000_0000\` that you can trust, using OpenOCD's \`dump_image\`.`,
        steps: [
          {
            ask: 'What length do you ask for, and where does the flash end?',
            md: `512 KB = 512 × 1024 = 524,288 bytes = **0x80000**. The flash spans 0x1000_0000 to 0x1000_0000 + 0x80000 − 1 = **0x1007_FFFF**.`,
          },
          {
            ask: 'Which command do you run, and why is it safe?',
            md: `After \`reset halt\`, run \`dump_image backup1.bin 0x10000000 0x80000\`. \`dump_image\` copies target memory into a file on your PC. It writes nothing to the board.`,
          },
          {
            ask: 'How do you know the read is complete?',
            md: `Check the file size with \`ls -l backup1.bin\`. It must be exactly 524,288 bytes. A shorter file means the read stopped early.`,
          },
          {
            ask: 'How do you know the read is correct?',
            md: `Read again into \`backup2.bin\` and compare: \`cmp backup1.bin backup2.bin\` prints nothing when the files are identical. A difference points at the connection (wiring or probe speed). Fix that and read again before you trust either file.`,
          },
          {
            ask: 'Does the content look like firmware?',
            md: `If the dump is all \`FF\`, the flash is erased or the read went wrong. On an eCTF board the MITRE bootloader sits at 0x1000_0000, so expect its vector table at the start: a RAM address, then odd addresses between 0x1000_0000 and 0x1007_FFFF.`,
          },
        ],
        takeaway: `Two identical 524,288-byte reads that start with a sensible vector table make a backup you can trust. Make it before any change and store it read-only. The same three checks (size, a repeat read, and a look at the first words) apply to a backup from any chip.`,
      },
      `## Worked example: orienting yourself in a dump

You have \`full.bin\`, read from an ESP32 development board you own. It's 4 MB of bytes with no labels. Before you disassemble anything, let's work out what's where, one check at a time. Each check uses something you already know about the layout.

1. **Size check.** The file is 4,194,304 bytes = 4 MB. That matches what \`flash_id\` reported, so the read covered the whole chip.
2. **Bootloader.** Offset \`0x1000\` should begin with \`E9\`, the image magic, because that's where the second-stage bootloader sits on the original ESP32.
3. **Partition table.** Read \`0x8000\` to \`0x8FFF\`. ESP-IDF's \`gen_esp32part.py\` converts the binary table back to readable CSV. Suppose it lists \`nvs\` at \`0x9000\`, \`phy_init\` at \`0xF000\` and \`factory\` at \`0x10000\`, size 1 MB.
4. **Application.** The table says the app is at \`0x10000\`, so that offset should again begin with \`E9\`. Suppose the first eight bytes there are \`E9 06 02 10 14 12 08 40\`. Read them with the header layout from the file-formats lesson: magic, 6 segments, flash mode code 2, and an entry address stored little-endian in bytes 4 to 7. Running \`image-info\` on that region lists the segments and their load addresses, which is everything a disassembler needs.
5. **Strings.** Run \`strings -n 8 full.bin | less\`. You'll find the project name, the ESP-IDF version, the compile date, log format strings, URLs, and anything else the developers left in.
6. **NVS.** The \`nvs\` partition holds key-value settings. On a device that has been used, that can include Wi-Fi credentials in plain form, unless NVS encryption is enabled. This is why a second-hand IoT device is a privacy problem as well as a security one.

What if none of this works? If the dump from offset \`0x1000\` onward looks like uniform noise, with no \`E9\`, no strings and no structure, then flash encryption is enabled and you're looking at ciphertext. That's the defence working.`,
      {
        t: 'worked',
        title: 'Cutting partitions out of an ESP32 dump',
        problem: `Continue with the dump above. \`full.bin\` is 4 MB, and the partition table lists \`nvs\` at \`0x9000\` with size \`0x6000\`, \`phy_init\` at \`0xF000\`, and \`factory\` at \`0x10000\` with size 1 MB. Cut the application and the NVS partition into files of their own, without changing \`full.bin\`.`,
        steps: [
          {
            ask: 'Does the NVS size agree with the layout?',
            md: `0x6000 = 24,576 bytes, and 0x9000 + 0x6000 = 0xF000, exactly where \`phy_init\` begins. The table is consistent, so NVS is 0x9000 to 0xEFFF.`,
          },
          {
            ask: 'Which bytes are the application?',
            md: `It starts at 0x10000 (65,536) and is 1 MB = 0x100000 = 1,048,576 bytes long, so it runs up to 0x10FFFF.`,
          },
          {
            ask: 'How do you turn those offsets into commands?',
            md: `\`dd\` copies a slice of a file in blocks. With 4096-byte blocks, every offset here divides exactly: 0x10000 / 4096 = 16, 0x100000 / 4096 = 256, 0x9000 / 4096 = 9 and 0x6000 / 4096 = 6.

\`\`\`
dd if=full.bin of=app.bin bs=4096 skip=16 count=256
dd if=full.bin of=nvs.bin bs=4096 skip=9 count=6
\`\`\`

\`if=\` is only read; each command writes a new file named by \`of=\`.`,
          },
          {
            ask: 'How do you check the cut before analysing it?',
            md: `\`app.bin\` should be 1,048,576 bytes and \`nvs.bin\` 24,576 bytes. \`xxd -l 16 app.bin\` should show \`E9\` as the first byte. Anything else means a wrong offset (or encrypted flash), so recheck before you go further.`,
          },
        ],
        takeaway: `The application is 0x10000 to 0x10FFFF and NVS is 0x9000 to 0xEFFF. Partition offsets become \`dd\` arguments once you divide by the block size, and each cut is checked by its size and its first byte. \`full.bin\` itself is never modified.`,
      },
      {
        t: 'predict',
        q: 'A product enables flash encryption on an ESP32 but leaves the UART ROM bootloader fully functional. An attacker reads the whole flash with esptool. What do they get?',
        choices: [
          {
            t: 'The plaintext firmware, because the ROM bootloader decrypts on read',
            why: `The serial read command returns the raw contents of the flash chip. Decryption happens in the path the CPU uses to execute and map flash. The download protocol's raw read doesn't go through that path.`,
          },
          {
            t: 'Ciphertext: the bytes stored in the flash chip, which are all encrypted',
            ok: true,
            why: `A raw flash read returns what is physically stored, whether the ROM loader does it or a clip on the chip does. The key is in eFuse, where software can't read it out, and without the key those bytes aren't useful.`,
          },
          {
            t: 'Nothing: the read command fails',
            why: `Whether the command is available depends on the download-mode configuration. Encryption on its own doesn't disable it. It changes what the bytes mean.`,
          },
        ],
        reveal: `Be precise about what flash encryption gives you. It protects the **confidentiality of the stored bytes**, and that's all.

It doesn't by itself stop someone writing to flash or running their own code. That's what secure boot is for. It also doesn't close the download mode, which has its own eFuse settings (see "secure download mode" and the UART download-mode eFuses in the ESP-IDF security guide).

The ESP-IDF documentation describes a development mode and a release mode for flash encryption. Only the release configuration is meant for products.

One more caution. Espressif has published advisories about fault-injection attacks on every revision of the original ESP32: CVE-2019-15894 and CVE-2019-17391 on the earlier silicon, and AR2023-005 (electromagnetic fault injection, no mitigation) on revisions v3.0 and v3.1. A newer revision closed the two 2019 attacks. It did not make the chip immune to fault injection.

So the defence is strong, but it isn't absolute.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Testing the lock only with the tool you normally use',
        md: `Say you enable readout protection and then confirm that your IDE can no longer read the chip. You've closed one path out of three.

Test every path, on a unit configured the way production units will be:

- the debug port, with the vendor tool *and* with OpenOCD;
- the ROM or serial bootloader's read command;
- any external memory, with a reader.

Also test what the lock does to *you*. Can you still update the device? What happens on a mass erase?`,
      },
      `## The designer's side: closing each path

Now turn round and look at the same three paths as the person who has to protect the product. Each path has its own lock, and the table adds two rows that aren't paths at all: what a factory reset does, and what you plan for when the locks fail.

| Path | Lock | Platform notes |
|---|---|---|
| Debug port | Disable or password-protect debug access | **MSPM0L2228**: NONMAIN boot configuration, three SWD security levels: no restrictions (factory default), custom (debug access enabled / password / disabled), or SWD fully disabled (TRM SLAU847F, section 1.4.2.1). **ESP32 family**: JTAG-disable eFuses, set automatically when secure boot or flash encryption release mode is enabled; see the security guides for the eFuse names on your chip. **MAX78000**: consult the user guide and datasheet for the part's debug-lock mechanism (not verified by this course) |
| ROM / serial bootloader | Disable it, restrict it, or require a password | **MSPM0L2228**: the NONMAIN boot configuration has a BSL pin-invoke option and a bootloader-mode setting, and a separate BSL configuration block. The BSL uses UART or I2C, always requires a 256-bit password, is enabled by default and can be disabled in NONMAIN (TRM SLAU847F, section 1.4.3). **MAX78000**: a serial boot ROM interface exists (MITRE's 2025 procedure enters it by holding the UART0 RX and SWDCLK pads low at power-up); its lock options are a datasheet item this course has not verified. **ESP32 family**: secure download mode or disabling UART download mode by eFuse |
| External flash | Encrypt what is stored; keep keys inside the processor | **ESP32 family**: flash encryption (AES-256 with an eFuse key on the original ESP32; XTS-AES on newer chips). Parts with internal flash, such as the MAX78000 and MSPM0L2228, have no external bus to clip onto |
| Factory reset / mass erase | Decide whether it is allowed and what it wipes | **MSPM0L2228**: mass erase and factory reset can each be enabled, password-protected (128-bit passwords) or disabled in NONMAIN. This matters for more than erasing: an SWD mass erase or factory reset overrides static flash write protection unless those commands are password-protected or disabled (TRM SLAU847F, sections 1.4.2.2 and 1.4.2.3) |
| Everything else | Assume a determined attacker eventually reads one device | Per-device keys, so one extraction does not break every unit; no global secret in firmware |

Before you set any of these, know that many of them are **one-way**. An eFuse cannot be un-burned. A NONMAIN configuration that disables both debug and the bootloader, with no recovery path, leaves a board that can never be reprogrammed.

Practise on a board you are prepared to lose, and keep a written record of what was set.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Setting a lock you can still get past',
        md: `A mistake in this table costs you the board, so work in an order that keeps a way back.

- Make a verified backup first (the MAX78000 worked example above shows the checks), and write down the exact settings you intend before you apply them.
- Where the platform offers a password-protected level as well as a disabled one, as the MSPM0L2228's SWD settings do, try the password level first. It keeps a way in for whoever holds the password.
- On the configured unit, confirm that your update path still works, and find out what a mass erase or factory reset would wipe, before you rely on either.
- On an eCTF 2026 board, the rules say a UniFlash factory reset removes the attack-phase secure bootloader and can't be undone. Don't run one unless that is what you intend.
- Burn eFuses only on a board you are prepared to lose.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You are about to apply a new MSPM0 NONMAIN configuration to your only development board. Which setting still leaves you a way back in if the new firmware turns out to be broken?',
            kind: 'security',
            choices: [
              {
                t: 'SWD access protected by a password you hold',
                ok: true,
                why: `A password level keeps the debug port usable for whoever has the password, so you can still reprogram the board after a bad update.`,
              },
              {
                t: 'SWD fully disabled, with the bootstrap loader disabled as well',
                why: `With both paths closed and no other recovery path, the warning above applies: the board can never be reprogrammed.`,
              },
              {
                t: 'SWD fully disabled, with mass erase disabled in NONMAIN too',
                why: `Disabling mass erase removes one more way to recover the chip. It makes the configuration harder to undo, not easier.`,
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Why not rely on the lock alone?',
        md: `Readout protection is a check, performed by hardware and boot code. Checks can sometimes be glitched, and they can have implementation flaws. Several chip families have had published bypasses.

So a sound design uses layers. Lock the ports, encrypt stored secrets, authenticate what boots, and give each device its own keys. With all of those in place, the worst case is one compromised unit.

The security section covers fault injection and how to make checks harder to skip.`,
      },
      {
        t: 'widget',
        name: 'firmware-inspector',
        props: { image: 'lockbox' },
        caption:
          'lockbox.bin is a raw dump with no ELF and no symbols, as if you had read it from a device. For this lesson, open the Strings view and do the credential task: what does one read-out give away? The load-address task uses the vector-table method from the next lesson, so come back to it then.',
      },
      {
        t: 'exercise',
        prompt: `You carve the application out of an ESP32 dump at the offset the partition table gives. Its first eight bytes are \`E9 06 02 10 14 12 08 40\`. What is the image's **entry address**? Give it in hex.`,
        hints: [
          'Start at the front. Which byte tells you this really is an image, and which of the bytes after it are one-byte fields?',
          'The header starts with four one-byte fields (magic, segment count, flash mode, speed/size). The entry address is the 32-bit field that comes after them. Which byte order does an ESP32 store it in?',
          'Here is the method: take bytes 4 to 7 and read them as a little-endian word, so the last byte is the most significant.',
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(0[xX])?40081214\\s*$'],
          nudge: 'Bytes 4 to 7 are 14 12 08 40. The word is stored little-endian, so reverse the bytes to read it.',
        },
        solution: `Let's read the bytes in order. Byte 0 is the magic, \`0xE9\`. Byte 1 says 6 segments. Byte 2 is the flash mode, and byte 3 packs the flash frequency (low nibble) and size (high nibble).

That leaves bytes 4 to 7, \`14 12 08 40\`, which are the entry address. It's stored little-endian, so read it from the last byte back to the first: **0x40081214**.

Does that value make sense? It's an address in the ESP32's internal RAM region for code (IRAM, \`0x4008_0000\` upward), which is where the application's start-up function is placed. It isn't a flash offset. The segment table that follows the header says which bytes of the file are loaded or mapped at which address.

If byte 0 were not \`E9\`, you'd be at the wrong offset, or looking at encrypted flash.`,
      },
      `## Harder application: an extraction threat model for your own product

Let's put both halves of the lesson together on one product. A **threat model** here means a list of what an attacker could try, with what each attempt gets them.

The product is an ESP32-C3 sensor node. Its firmware holds a device certificate and private key for a cloud service, and the customer's Wi-Fi credentials. Fill in the table for the product as built *without* any security configuration, then with one.

| Attacker action | No configuration | With flash encryption (release mode), secure boot, per-device key |
|---|---|---|
| Plug in USB, run \`esptool read_flash\` | Full plaintext firmware, key, Wi-Fi password | Download mode restricted; a raw read, if possible at all, yields ciphertext |
| Attach JTAG over the built-in USB | Halt, dump RAM, read decrypted key in memory | JTAG disabled by eFuse |
| Read the SPI flash chip directly | Same plaintext | Ciphertext |
| Flash modified firmware that prints the key | Works | Rejected: signature does not verify |
| Extract one device by fault injection in a lab | Not needed | Possible in principle; yields that device's key only |

The right-hand column is what you expect. Now write the verification plan that checks it: for each row, the exact command you would run against a production unit, and the output that counts as a pass.

Don't skip this step. A defence you have not tried to defeat with the attacker's own tools is an assumption.`,
      {
        t: 'refs',
        items: [
          { title: 'esptool', url: 'https://github.com/espressif/esptool' },
          {
            title: 'ESP-IDF: flash encryption',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/flash-encryption.rst',
          },
          {
            title: 'ESP-IDF: partition tables',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/partition-tables.rst',
          },
          {
            title: 'ESP-IDF: security advisories index (vulnerabilities.rst)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/vulnerabilities.rst',
          },
          {
            title: 'TI MSPM0 SDK: NONMAIN boot configuration for the L2228',
            url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/examples/nortos/LP_MSPM0L2228/boot_manager/customer_secure_image_with_bootloader/boot_config.h',
          },
          {
            title: 'eCTF 2025 reference design: firmware.ld (bootloader and team flash regions)',
            url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example/blob/master/decoder/firmware.ld',
          },
        ],
      },
    ],
    quiz: [
      {
        q: "A chip's marking suggests part X. Which check best confirms it before you rely on X's datasheet?",
        kind: 'circuit',
        choices: [
          {
            t: "Compare the board's power and ground pins with the datasheet pinout",
            ok: true,
            why: `The positions of the power and ground pins are fixed by the die and the package. You can measure them quickly with the board off, and they differ between unrelated parts.`,
          },
          {
            t: 'Check that the package colour and finish match the photo in the datasheet',
            why: `Nearly all packages are the same black epoxy, so appearance doesn't tell one part from another.`,
          },
          {
            t: "Measure the chip's supply current and compare it with the typical figure",
            why: `Current depends far more on the firmware and the operating mode than on which part it is.`,
          },
        ],
      },
      {
        q: 'Why is an external SPI flash chip a weaker place for firmware than internal flash, absent encryption?',
        kind: 'security',
        choices: [
          {
            t: 'It can be read by clipping onto its pins, bypassing the processor',
            ok: true,
            why: `The memory chip answers any SPI master that talks to it. The processor's debug locks and boot settings never get involved.`,
          },
          {
            t: "SPI flash loses its data sooner than a microcontroller's internal flash",
            why: `How long the data lasts isn't the issue. The issue is who can talk to the memory.`,
          },
          {
            t: 'External flash cannot be write-protected, so anyone can alter it',
            why: `Many SPI flash chips do have write-protection features. The question is about keeping the contents confidential, and write protection doesn't help with that.`,
          },
        ],
      },
      {
        q: 'A team disables SWD in their MSPM0 configuration but leaves the ROM bootstrap loader enabled with its default settings. What should they verify?',
        kind: 'security',
        choices: [
          {
            t: 'What the bootstrap loader still allows without authentication',
            ok: true,
            why: `Each access path has its own lock, and closing one says nothing about the others. On this family the loader is enabled by default and sits behind a 256-bit password. So the concrete checks on a production unit are: which password is programmed, who knows it, and what the loader does before and after the password is supplied.`,
          },
          {
            t: 'Nothing further: disabling SWD disables all external access',
            why: `The debug port and the serial bootloader are separate mechanisms, and each has its own configuration fields.`,
          },
          {
            t: 'Only that the device still boots and runs its application',
            why: `If it boots, you know the configuration didn't brick the device. That tells you nothing about what an outsider can read.`,
          },
        ],
      },
      {
        q: 'You read an ESP32 dump and find no 0xE9 magic at the bootloader offset, no readable strings, and byte values that look uniformly random. What is the most likely explanation?',
        kind: 'security',
        choices: [
          {
            t: 'Flash encryption is enabled and the dump is ciphertext',
            ok: true,
            why: `Encrypted data has no structure and no text, and a raw read returns exactly what is stored. All three symptoms fit.`,
          },
          {
            t: 'The flash is erased, and erased cells read back as noise',
            why: `Erased NOR flash reads as 0xFF everywhere. That's the opposite of random-looking.`,
          },
          {
            t: 'The wrong baud rate was used for the download, garbling every byte',
            why: `The download protocol is checksummed. A rate problem would cause failures and retries. It wouldn't leave you with a successfully saved file of noise.`,
          },
        ],
      },
      {
        q: 'Why give each device its own key instead of one key in the firmware for all units?',
        kind: 'security',
        choices: [
          {
            t: 'So that extracting one device compromises that device only',
            ok: true,
            why: `The two defences do different jobs. Locks reduce the chance of extraction. Per-device keys limit the damage when it happens anyway.`,
          },
          {
            t: 'Per-device keys make the firmware smaller, since no key table is needed',
            why: `They cost you something: extra provisioning work and storage. What you get in return is a smaller blast radius.`,
          },
          {
            t: 'A shared key cannot be stored in flash without being encrypted',
            why: `It can be stored perfectly well, and that's the problem: every unit then contains the secret for all of them.`,
          },
        ],
      },
      {
        q: 'Before enabling an irreversible debug-disable setting on your only board, what should you have done?',
        kind: 'concept',
        choices: [
          {
            t: 'Confirmed a recovery or update path that does not need the debug port',
            ok: true,
            why: `One-way settings remove your own access too. If the update path that's left turns out to be broken, the board is permanently stuck.`,
          },
          {
            t: 'Saved the ELF and the map file, so the board can always be reprogrammed from them',
            why: `Keeping the ELF is good practice, but files on your PC don't restore access to a chip that can no longer be programmed.`,
          },
          {
            t: 'Nothing: the setting can always be cleared again by a mass erase',
            why: `Whether mass erase is permitted is itself one of the settings. And eFuse-based locks can't be cleared at all.`,
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 12
  {
    id: 'dbg-static-analysis',
    title: 'Reading a firmware image: triage, disassembly and Ghidra',
    minutes: 70,
    summary:
      'You work out the load address from the vector table, use strings and constants as landmarks, read short pieces of disassembly, and set up Ghidra for a raw image.',
    skills: ['dbg-fw-triage', 'dbg-disasm-read'],
    blocks: [
      `## What static analysis of a firmware image involves

Suppose you have a raw binary, read from a device you own. Whether it's 600 bytes or 600 kilobytes, it has no symbols, no sections and no file name that helps. **Static analysis** is reading an image like that without running it.

What happens if you point a disassembler at it with default settings? You get thousands of lines of nonsense. The disassembler is missing three facts: which instruction set the code uses, where the image sits in memory, and where code ends and data begins.

Reverse engineering firmware is mostly a matter of answering those three questions with evidence, and then letting the tools do the bulk work. This is also how you audit your own release: if you can find something this way, so can anyone.`,
      `## Triage: what to find out before you disassemble

**Triage** means a quick first sorting. Here it's the few checks that answer the three questions above, plus a fourth point about how the same skill applies to a live device.

### 1. What architecture is it?

Usually you know the chip. If you don't, the image tells you, because each kind of image has recognisable features:

- A Cortex-M image starts with a vector table (we'll look at it next) whose entries are small odd numbers in the flash range.
- An ESP32 application image starts with \`0xE9\`.
- Arm Thumb code is full of two-byte instructions whose high byte is often \`0x4x\`, \`0xBx\`, \`0xDx\` or \`0xFx\`. The pair \`70 47\` (\`bx lr\`, the function return) is everywhere.

### 2. Where is it loaded? The Cortex-M vector table

A \`.bin\` carries no address, so you have to work out where it belongs. On a Cortex-M the image itself gives you the evidence, in its first few words.

A Cortex-M image begins with the **vector table**, a table of 32-bit little-endian words that the core reads to find its starting stack pointer and its exception handlers:

| Offset | Entry |
|---|---|
| 0x00 | Initial stack pointer |
| 0x04 | Reset handler |
| 0x08 | NMI handler |
| 0x0C | HardFault handler |
| … | Further exceptions, then one entry per interrupt |

Three facts about this table make it a powerful landmark:

- The **initial SP** (stack pointer) points to the top of RAM, so it reveals the RAM base and often the RAM size.
- Every handler address is **odd**, because bit 0 marks Thumb code.
- All handler addresses lie **inside the image**. The reset handler is typically one of the first functions, placed a little way past the table. So \`reset vector − (small offset)\`, rounded down, gives the **load address**.

Don't be put off if most of the table is one value repeated. Unused entries all point to the same default handler, so a table full of one repeated value with a few different ones is normal.

### 3. Where does code end and data begin?

Code and data sit side by side in the image, and nothing in a raw file marks the boundary. You find it from four kinds of evidence.

- **Strings** mark \`.rodata\`.
- **Literal pools** are small tables of 32-bit constants that the compiler places after each Thumb function, for the function to load from. Those words are data in the middle of code. They're also useful to you, because they are the addresses the function uses: peripheral registers, RAM variables, strings.
- **Entropy** is a measure of how random the bytes look. Code and text have visible structure. Compressed or encrypted regions look uniformly random. Long runs of \`0xFF\` are erased flash, and runs of \`0x00\` are padding.
- **Known constants** identify algorithms. Cryptographic algorithms contain fixed tables: SHA-256's round constants start \`0x428A2F98, 0x71374491\`, AES has its S-box starting \`63 7C 77 7B\`, and CRC-32 tables start \`00000000 77073096\`. Finding one tells you what the code nearby does without your reading a single instruction.

### 4. Inspecting live memory is the same activity

Earlier lessons had you inspect a live device's memory with \`x/\` in GDB or \`mdw\` in OpenOCD. Inspecting a dump in a hex viewer is the same skill.

In both cases you ask the same question of each word. Is it a pointer into flash (code or a constant), into RAM (a variable), into the peripheral region (a register), or is it only a number?

With practice you can tell from the value. On a Cortex-M, \`0x20000418\` is almost certainly a RAM address, \`0x40001000\` is a peripheral, and \`0x08000131\` is code (it's odd, and it's in flash).`,
      {
        t: 'check',
        questions: [
          {
            q: 'In a Cortex-M dump whose flash starts at `0x0800_0000`, you find these four words. Which one is most likely a function pointer?',
            kind: 'arch',
            choices: [
              {
                t: '`0x08001A3D`',
                ok: true,
                why: `It lies in the flash range and it's odd. An odd flash address is how Thumb code addresses are written, with bit 0 as the Thumb marker.`,
              },
              {
                t: '`0x08003F20`',
                why: `It's in flash, but it's even. Function pointers carry the Thumb bit, so an even flash address more often points at data such as a string or a table.`,
              },
              {
                t: '`0x20000C00`',
                why: `This value falls in the RAM range, so it most likely points at a variable or into the stack.`,
              },
              {
                t: '`0x40004400`',
                why: `This is in the peripheral region, so it's most likely the address of a register.`,
              },
            ],
          },
        ],
      },
      `## Worked example: the first sixteen bytes

Let's see how much sixteen bytes can tell you. A dump from a Cortex-M0+ device begins:

\`\`\`
00000000: 00 10 00 20  41 20 00 08  81 20 00 08  83 20 00 08
\`\`\`

Group the bytes in fours and read each group as a little-endian word, which means reversing its bytes:

- \`0x20001000\` is the initial SP. So RAM is at \`0x2000_0000\`, and the stack starts 4 kB above its base.
- \`0x08002041\` is the reset vector. It's odd, so it's Thumb code, and the handler itself is at \`0x08002040\`.
- \`0x08002081\` and \`0x08002083\` are the NMI and HardFault vectors, with handlers at \`0x08002080\` and \`0x08002082\`. Those are two bytes apart, so each handler is a single 2-byte instruction: an infinite loop, \`b .\` (\`fe e7\`).

Now for the load address. The vector table of a Cortex-M0+ with 16 exception slots is 0x40 bytes long. If the reset handler directly follows the table, the handler is 0x40 bytes into the file, and the image base is \`0x08002040 − 0x40 = 0x08002000\`.

Look at that result. On a part whose flash begins at \`0x0800_0000\`, it isn't the start of flash. The first \`0x2000\` bytes (8 KiB) belong to something else: a **bootloader**. You've learned the device's boot architecture from four words.

The eCTF layouts follow the same pattern: team firmware is linked at \`0x1000_E000\` behind a bootloader at \`0x1000_0000\` (2024, 2025), or at \`0x0000_6000\` (2026).

A base worked out this way is a hypothesis, so check it. With base \`0x08002000\`, every literal-pool pointer into flash should land on something sensible, such as the start of a string. If the pointers land mid-string, the base is wrong.

### The triage order

Here's the whole procedure as a checklist. Do these in order on any raw image, and write each result down before you start the next:

1. **Size and shape.** How long is the file? Is the end padded with \`FF\` or \`00\`?
2. **First 16 bytes as four little-endian words.** A RAM address followed by odd flash addresses is a Cortex-M vector table; \`E9\` is an ESP image; \`7F 45 4C 46\` is an ELF you were not expecting.
3. **Initial SP.** It gives you the RAM base and a lower bound on RAM size.
4. **Reset vector.** Clear bit 0, then subtract the handler's offset in the file. The result is the **load address**. Test it: every non-zero vector must fall inside \`base … base + file length\`.
5. **Does the base equal the start of flash?** If not, something else boots first.
6. **Strings**, with offsets. Add the base to each offset to get the address that code will use to refer to the string.
7. **Constants and entropy.** Known tables name the algorithms, high-entropy blocks are compressed or encrypted, and flat runs are padding.
8. Only now **disassemble**, starting from the reset handler and from the code that refers to the interesting strings.

The inspector below gives you a different image from the worked example. Its base is not the one we found above, so you'll have to derive it.`,
      {
        t: 'widget',
        name: 'firmware-inspector',
        props: { image: 'lockbox' },
        caption:
          'Do the triage on lockbox.bin in the order above. Use the Vectors view for steps 2 to 5 and the Strings view for step 6. The tool checks your load address, the credential, and the memory address the credential lives at.',
      },
      {
        t: 'figure',
        caption:
          'The four words from "The first sixteen bytes" and the memory map they imply, with higher addresses at the top. The addresses come from that example; the block heights are not to scale.',
        svg: `<svg viewBox="0 0 700 310" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Four vector table words with arrows to the memory regions they point at">
<defs><marker id="dbgc-f3-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<text x="135" y="26" text-anchor="middle" font-weight="600" fill="currentColor">First four words</text>
<text x="555" y="26" text-anchor="middle" font-weight="600" fill="currentColor">Memory map they imply</text>
<rect x="20" y="45" width="230" height="36" fill="var(--surface)" stroke="currentColor"/>
<text x="32" y="68" fill="currentColor">0x2000_1000 initial SP</text>
<rect x="20" y="95" width="230" height="36" fill="var(--surface)" stroke="currentColor"/>
<text x="32" y="118" fill="currentColor">0x0800_2041 reset</text>
<rect x="20" y="145" width="230" height="36" fill="var(--surface)" stroke="currentColor"/>
<text x="32" y="168" fill="currentColor">0x0800_2081 NMI</text>
<rect x="20" y="195" width="230" height="36" fill="var(--surface)" stroke="currentColor"/>
<text x="32" y="218" fill="currentColor">0x0800_2083 HardFault</text>
<text x="20" y="262" font-size="13" fill="var(--muted)">bit 0 set means Thumb code;</text>
<text x="20" y="282" font-size="13" fill="var(--muted)">clear it to get the handler</text>
<rect x="420" y="40" width="270" height="52" fill="var(--surface)" stroke="currentColor"/>
<text x="555" y="61" text-anchor="middle" fill="currentColor">RAM from 0x2000_0000</text>
<text x="555" y="81" text-anchor="middle" fill="currentColor">stack top 0x2000_1000</text>
<rect x="420" y="110" width="270" height="40" fill="var(--copper-soft)" stroke="currentColor"/>
<text x="555" y="135" text-anchor="middle" fill="currentColor">0x0800_2080 NMI, HardFault</text>
<rect x="420" y="150" width="270" height="40" fill="var(--copper-soft)" stroke="currentColor"/>
<text x="555" y="175" text-anchor="middle" fill="currentColor">0x0800_2040 reset handler</text>
<rect x="420" y="190" width="270" height="40" fill="var(--copper-soft)" stroke="currentColor"/>
<text x="555" y="215" text-anchor="middle" fill="currentColor">0x0800_2000 vector table</text>
<rect x="420" y="245" width="270" height="55" fill="var(--surface)" stroke="currentColor" stroke-dasharray="5 4"/>
<text x="555" y="267" text-anchor="middle" fill="currentColor">0x0800_0000 to 0x0800_1FFF</text>
<text x="555" y="288" text-anchor="middle" font-size="13" fill="var(--muted)">bootloader (inferred)</text>
<line x1="250" y1="63" x2="414" y2="66" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f3-arr)"/>
<line x1="250" y1="113" x2="414" y2="168" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f3-arr)"/>
<line x1="250" y1="163" x2="414" y2="128" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f3-arr)"/>
<line x1="250" y1="213" x2="414" y2="134" stroke="currentColor" stroke-width="1.5" marker-end="url(#dbgc-f3-arr)"/>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A raw image is 0x3000 bytes long. From its reset vector you derive a base of `0x08002000`, but another vector in its table reads `0x08006011`. What does that tell you?',
            kind: 'arch',
            choices: [
              {
                t: 'The base fails the range test, so recheck it',
                ok: true,
                why: `With that base the image covers 0x08002000 up to 0x08005000, and 0x08006010 lies beyond its end. Every non-zero vector should land inside the image, so the derivation needs another look.`,
              },
              {
                t: 'That handler is in the bootloader below the image',
                why: `A bootloader found this way sits below the image base, at lower addresses. This vector points above the end of the image.`,
              },
              {
                t: 'Nothing: handlers can point anywhere in the flash',
                why: `The handlers belong to the same image as the table. One that points outside it is evidence against the base you derived.`,
              },
              {
                t: 'It is a literal-pool word, so it can be ignored',
                why: `Literal pools sit after functions. The vector table is at the very start of the image, and every word in it is read by the core.`,
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Confirming a load address with a string',
        problem: `A raw Cortex-M image from a board you own starts with the words \`0x20002000\` and \`0x080020C1\`. Its vector table is 0xC0 bytes long and the reset handler follows it directly. \`strings -t x\` finds \`ACCESS DENIED\` at file offset \`0x1F30\`. Derive the load address, then test it against the string.`,
        steps: [
          {
            ask: 'What base do the vectors suggest?',
            md: `Clear the Thumb bit: 0x080020C1 becomes 0x080020C0. Subtract the handler's offset in the file, 0xC0: base = 0x080020C0 − 0xC0 = **0x08002000**.`,
          },
          {
            ask: 'If that base is right, at what address does the code see the string?',
            md: `Base plus file offset: 0x08002000 + 0x1F30 = **0x08003F30**.`,
          },
          {
            ask: 'What bytes would you expect in a literal pool of a function that uses the string?',
            md: `The address as a little-endian word: \`30 3F 00 08\`. Search the dump for that byte sequence with your hex viewer's search.`,
          },
          {
            ask: 'What do the two possible results mean?',
            md: `If the bytes appear at a 4-byte-aligned offset just after some function's code, that function loads the string's address, and the base is confirmed by independent evidence.

If they appear nowhere, no code refers to the string at that address, which suggests the base is wrong. Recheck the table length and the vectors before you go any further.`,
          },
        ],
        takeaway: `The vectors give a base of 0x08002000, and finding the word 0x08003F30 in a literal pool confirms it. A base derived from the vector table is a hypothesis; one string pointer is a cheap second piece of evidence, and it's worth having before you import the image anywhere.`,
      },
      `## Reading disassembly

Triage tells you where to look. At some point you have to read the instructions themselves.

You don't need to be able to write assembly for this. You need to recognise a handful of shapes. One piece of background first: arguments arrive in \`r0\` to \`r3\` on Arm and \`a0\` to \`a7\` on RISC-V, and the return value leaves in \`r0\` or \`a0\`.

### The first shape: a register write

Setting one bit in a peripheral register is something firmware does constantly, so it's a good first shape to learn. Here's what it looks like once it's compiled. This listing is from the app's bundled Thumb image, built with clang from the C shown.`,
      {
        t: 'code',
        lang: 'text',
        status: 'reviewed',
        caption:
          'Thumb (Cortex-M0+) disassembly of led_on() from the bundled synthetic image. The C source is: void led_on(void) { GPIO_OUT |= 1u << 5; }',
        code: String.raw`0800011c  4802      ldr   r0, [pc, #0x8]   @ 0x8000128
0800011e  6801      ldr   r1, [r0]
08000120  2220      movs  r2, #0x20
08000122  430a      orrs  r2, r1
08000124  6002      str   r2, [r0]
08000126  4770      bx    lr
08000128  40000004  .word 0x40000004`,
        explain: [
          {
            lines: '1',
            md: 'This loads a 32-bit constant from the literal pool that sits right after the function. `r0` now holds 0x40000004, which is an address in the peripheral region.',
          },
          { lines: '2', md: 'This reads the register at that address into `r1`.' },
          { lines: '3-4', md: '0x20 is bit 5. These two lines OR it into the value that was read.' },
          {
            lines: '5',
            md: 'This writes the result back to the same address. Read, modify, write: that sequence is what `|=` on a memory-mapped register turns into.',
          },
          { lines: '6', md: 'This is the return. It branches to the address held in the link register.' },
          {
            lines: '7',
            md: 'This line is not an instruction. It is the literal that the first line loaded. A disassembler that tries to decode it as code produces garbage here.',
          },
        ],
      },
      `Here's the same function compiled for RISC-V, from the same C source. Look for the same read, modify, write sequence:`,
      {
        t: 'code',
        lang: 'text',
        status: 'reviewed',
        caption: 'RV32 disassembly of led_on() from the bundled synthetic image.',
        code: String.raw`80000138  lui   a0, 0x40000
8000013c  lw    a1, 0x4(a0)
80000140  ori   a1, a1, 0x20
80000144  sw    a1, 0x4(a0)
80000148  ret`,
        explain: [
          {
            lines: '1',
            md: '`lui` loads the upper 20 bits, so `a0` = 0x40000000. RISC-V builds an address from an upper part and a 12-bit offset, which is why there is no literal pool here.',
          },
          {
            lines: '2-4',
            md: 'These load a word from 0x40000004, OR in bit 5, and store it back. `0x4(a0)` means the address `a0 + 4`.',
          },
        ],
      },
      {
        t: 'check',
        questions: [
          {
            q: 'An RV32 listing shows `lui a0, 0x40001` followed by `sw a1, 0x8(a0)`. Which address does the store write?',
            kind: 'code',
            choices: [
              {
                t: '`0x40001008`',
                ok: true,
                why: `\`lui\` puts 0x40001 in the upper 20 bits, giving 0x40001000, and the store adds its offset of 8.`,
              },
              {
                t: '`0x40001000`',
                why: `This is the base that \`lui\` builds. The store adds its offset to that base before writing.`,
              },
              {
                t: '`0x00040009`',
                why: `\`lui\` shifts its operand left by 12 bits. Adding the offset to the unshifted operand mixes up the upper part and the low 12 bits.`,
              },
              {
                t: '`0x40000008`',
                why: `This drops the last digit of the \`lui\` operand. The upper part is 0x40001, so the base is 0x40001000.`,
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Reading a register clear',
        problem: `This is a sketch in the same style as the listings above (addresses and encodings left out, and the register address is illustrative). Work out what it does to which register, and write the C it came from.`,
        lang: 'text',
        code: `ldr   r0, [pc, #0x8]   @ loads the word after bx lr
ldr   r1, [r0]
movs  r2, #0x40
bics  r1, r2
str   r1, [r0]
bx    lr
.word 0x40000008`,
        steps: [
          {
            ask: 'Which address does the function work on?',
            md: `The first instruction loads the literal after the return, so \`r0\` = 0x40000008. That is in the peripheral region, so this is a register access.`,
          },
          {
            ask: 'What happens to the value that is read?',
            md: `It is read into \`r1\`. Then \`bics r1, r2\` clears in \`r1\` every bit that is set in \`r2\`. \`r2\` = 0x40 = 1 << 6, so bit 6 is cleared and the other bits are kept.`,
          },
          {
            ask: 'Where does the result go?',
            md: `Back to the same address. It's read, modify, write again, with AND NOT in the middle in place of OR.`,
          },
          {
            ask: 'What C produces this?',
            md: `\`REG &= ~(1u << 6);\`, where \`REG\` is the 32-bit register at 0x40000008. On a real chip you would name the register from the reference manual or SVD file.`,
          },
        ],
        takeaway: `The function clears bit 6 of the register at 0x40000008 and leaves the other 31 bits alone. \`orrs\` sets a bit and \`bics\` clears one; once you know both, most register writes in a dump read like the C they came from. Before you repeat such a write on hardware, look up what that bit controls.`,
      },
      `### The second shape: a compare loop

The next shape to learn is a loop that walks along two strings and compares them. Every string comparison has this shape, and so do many password checks.`,
      {
        t: 'code',
        lang: 'text',
        status: 'reviewed',
        caption:
          'Thumb disassembly of str_equal(a, b) from the bundled image. The function returns 1 if the strings match.',
        code: String.raw`0800012c  780a      ldrb  r2, [r1]
0800012e  7803      ldrb  r3, [r0]
08000130  2b00      cmp   r3, #0x0
08000132  d004      beq   0x800013e
08000134  4293      cmp   r3, r2
08000136  d102      bne   0x800013e
08000138  1c49      adds  r1, r1, #0x1
0800013a  1c40      adds  r0, r0, #0x1
0800013c  e7f6      b     0x800012c
0800013e  1a99      subs  r1, r3, r2
08000140  4248      rsbs  r0, r1, #0
08000142  4148      adcs  r0, r1
08000144  4770      bx    lr`,
        explain: [
          {
            lines: '1-2',
            md: 'These load one byte from each string. `r0` and `r1` are the two pointer arguments.',
          },
          {
            lines: '3-4',
            md: 'If the byte from `a` is zero, the string has ended, so the code leaves the loop.',
          },
          {
            lines: '5-6',
            md: 'These compare the two bytes and leave the loop if they differ. **This is the early exit.** Because of it, the loop runs once per matching character.',
          },
          {
            lines: '7-9',
            md: 'These advance both pointers and branch backwards. Whenever you see a backward branch, you are looking at a loop.',
          },
          {
            lines: '10-12',
            md: 'This is a compiler idiom. It computes `(r3 == r2) ? 1 : 0` without using a branch.',
          },
        ],
      },
      {
        t: 'callout',
        kind: 'security',
        title: 'What the loop shape tells an attacker, and the fix',
        md: `Think about what the early exit does to the function's timing. The loop stops at the first byte that differs. So the time the function takes depends on how many leading characters of the guess are correct.

That's a **timing side channel**: information that leaks through how long something takes. With it, a secret can be recovered one character at a time.

The defence is a comparison that always processes every byte and accumulates the differences (\`diff |= a[i] ^ b[i]\`), with no branch that depends on the data. This is called a constant-time compare. In disassembly you can recognise one by its loop, whose only exit is the length counter.

The security section's timing-attack tool demonstrates both.`,
      },
      {
        t: 'widget',
        name: 'disasm-lab',
        props: { arch: 'thumb' },
        caption:
          'These are short Thumb functions from the bundled image. For each one, say what it does before you reveal the C.',
      },
      `## Ghidra orientation

Reading listings by hand works for one function. For a whole image you want a tool that keeps track of everything for you.

**Ghidra** is an open-source reverse-engineering suite from the NSA. It combines a disassembler, a **decompiler** (which reconstructs approximate C from machine code) and a cross-reference database. It won't understand a raw image until you tell it three things: the file format, the instruction set and the load address. Those are the same facts your triage produced.

### Import settings

1. Choose **File → Import File** and pick the \`.bin\`. Set the format to **Raw Binary**.
2. Set the **Language**. For a Cortex-M part choose ARM, little-endian, 32-bit, and the **Cortex** variant, which sets Thumb as the instruction mode. For an ESP32-C3 choose RISC-V 32-bit little-endian. Recent Ghidra releases include Xtensa for the ESP32 and S3.
3. Under **Options → Base Address**, enter the load address you derived from the vector table. A wrong base is the most common reason for a useless analysis, because every absolute pointer then misses its target.
4. An **ELF** needs none of this. Ghidra reads the architecture and addresses from the file. For an ESP32 application image, convert or load its segments at the addresses \`image_info\` prints.

### Describe the rest of memory

Your file only contains flash, but the code in it refers to RAM and to peripheral registers all the time. Ghidra needs to know that those addresses exist.

Open **Window → Memory Map** and add blocks for what isn't in the file: RAM at its base (uninitialised, read/write) and the peripheral region (uninitialised, read/write, marked volatile). Without them, the decompiler shows accesses to RAM variables and registers as errors instead of as memory references.

### Find the reset handler

The reset handler is where execution starts, so it's where you start too.

1. Go to the base address. Mark the first words as 32-bit **pointers** (select them and press \`P\`). Ghidra now shows the vector table as references.
2. Follow the second entry, the reset vector. Ghidra clears the Thumb bit for you. If the bytes there aren't yet shown as code, press \`D\` to disassemble and \`F\` to make a function.
3. Run **Auto Analyze**. Starting from the vectors, it follows calls and finds most functions.
4. Look at the reset handler's shape. You know what startup code does from the file-formats lesson, and you can see it here: a loop copying from flash to RAM (\`.data\`), a loop writing zeros (\`.bss\`), then a call. The call target is \`main\`. Rename it.

### Strings and cross-references

A **cross-reference** is Ghidra's record of which code refers to a given address. It's your main way of getting around.

1. **Window → Defined Strings** lists every string with its address.
2. Double-click one, then use **References → Show References to Address** on it. Each reference is a piece of code that uses the string.
3. That's the fastest route into unknown firmware. Find the string \`"ACCESS DENIED"\` and jump to the code that prints it. The branch right above it is the decision. The other side of that branch is what happens on success, and the condition is the check.
4. Rename functions and variables as you come to understand them (\`L\`). The decompiler view updates everywhere. Analysis is the gradual replacement of names like \`FUN_08004084\` with meaningful ones.

For peripheral registers, compare the addresses with the chip's reference manual or its SVD file. Community loaders exist that apply SVD names automatically.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Keep the original dump untouched',
        md: `Static analysis never touches the board, but the dump may be the only copy of firmware you can't rebuild. If you damage it, you lose the image you would restore the board from.

- Make the original read-only and record its hash (\`sha256sum full.bin\`), so you can show later that it hasn't changed.
- Import a copy into Ghidra, and do any cutting or patching on further copies.
- If a finding makes you want to write a register or reflash the board, treat that as a hardware step with its own backup and recovery plan, on a board you own.`,
      },
      {
        t: 'predict',
        q: 'You import a Cortex-M image into Ghidra with base address 0 when the correct base is 0x08004000. The code is position-dependent. What will you see?',
        choices: [
          {
            t: 'Correct disassembly and decompilation, with all addresses simply 0x08004000 lower',
            why: `It's true that individual instructions decode the same anywhere. But the constants they load are absolute addresses, and those don't shift with the base you typed in.`,
          },
          {
            t: 'Instructions decode, but absolute pointers land where nothing is loaded',
            ok: true,
            why: `Relative branches still work, so the instructions look fine. But every absolute pointer, including the vectors and all the literal-pool addresses, refers to 0x0800xxxx, and Ghidra has no bytes there.`,
          },
          {
            t: 'Ghidra refuses the import because the vectors fall outside the file',
            why: `Ghidra accepts any base for a raw binary. It has no way to know the base is wrong.`,
          },
        ],
        reveal: `You can learn to spot a wrong base. There are three tell-tale signs: the vector table points outside the image, no string has any cross-reference, and the decompiler is full of raw addresses in red.

To fix it, go to the Memory Map, move or rebase the block, and re-run the analysis.

It's better not to get there at all, which is why the vector-table arithmetic comes before you open Ghidra.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Starting with the decompiler',
        md: `If you open a 500 kB image and read decompiled functions from the top, you'll find it slow and discouraging. Most of what you see is library code: \`memcpy\`, \`printf\`, RTOS internals, crypto primitives.

Start from evidence instead. Use the strings, the known constants, the vector table, and the registers of the peripheral you care about. Those lead you to the dozen functions that matter.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'objdump or Ghidra?',
        md: `It depends on what you have in front of you.

If the file has symbols, or you only want a quick look at one function, use \`objdump -d\` (or \`llvm-objdump\`). It gives you an answer immediately and you can script it.

If you have a raw image of any size, use Ghidra. Its cross-references and decompiler repay the setup time many times over.

In both cases, use the hex viewer and \`strings\` first. They cost nothing, and they decide where you look.`,
      },
      {
        t: 'exercise',
        prompt: `A raw Cortex-M image's first two words are \`0x20008000\` and \`0x000060C1\`. The vector table is 0xC0 bytes long and the reset handler follows it directly. What is the image's load address? Give it in hex.`,
        hints: [
          'Look at the two words. Which one is an address inside the image, and what does its odd low bit mean?',
          "You know where the reset handler is in memory. From the table length, you also know where it is in the file. How do those two facts give you the address of the file's first byte?",
          "Here is the method: load address = (reset vector with bit 0 cleared) − (offset of the handler in the file). In this image the handler's offset equals the table length.",
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(0[xX])?0*6000\\s*$'],
          nudge: 'Take the reset handler address with bit 0 cleared, then subtract the size of the vector table.',
        },
        solution: `The second word is the reset vector. Clear its Thumb bit to get the handler's real address: reset handler = \`0x60C1 & ~1 = 0x60C0\`.

The handler directly follows the table, so it's 0xC0 bytes into the file. Subtract that to get back to the file's first byte: load address = \`0x60C0 − 0xC0\` = **0x6000**.

The first word tells you something too. The initial SP \`0x20008000\` says RAM tops out at \`0x20008000\`.

Now think about what \`0x6000\` means. On a part whose flash starts at 0, an image at \`0x6000\` means something else owns the first 24 kB. This is the shape of the 2026 eCTF layout, where the bootloader occupies \`0x0000\` to \`0x5FFF\`.`,
      },
      `## Harder application: audit an updater

Now use the whole method on something larger. The bundled \`updater.bin\` is a synthetic bootloader-style image. Treat it as a release you're about to ship, and audit it with the inspector the way an outsider would: with no source and no symbols.

Aim to answer these questions, and note the evidence for each answer:

1. What version is it? (A known-vulnerable version of a bootloader is found exactly this way.)
2. Which hash algorithm does it implement, and how do you know without reading code?
3. Where is the public key it verifies against, and in what format?
4. Is there a region that is neither code nor text? What is it likely to be?
5. From the strings, what does it do when verification fails?

Then ask the designer's question: does any of what you found matter?

Finding a **public** key in the image is not a problem. A public key isn't a secret, and that's the point of asymmetric signatures. A real finding would be a private key, a symmetric key used for authentication, or a string like "signature check skipped in debug build".`,
      {
        t: 'widget',
        name: 'firmware-inspector',
        props: { image: 'updater' },
        caption:
          'updater.bin contains a version string, an embedded public key, a hash constant table and a compressed block. Find each one from evidence in the bytes.',
      },
      {
        t: 'widget',
        name: 'disasm-lab',
        props: { arch: 'riscv' },
        caption:
          'These are the same functions, compiled for RV32. Compare how each architecture loads an address and how it returns a value.',
      },
      {
        t: 'refs',
        items: [
          { title: 'Ghidra', url: 'https://github.com/NationalSecurityAgency/ghidra' },
          { title: 'Arm CMSIS 6 (vector table and core definitions)', url: 'https://github.com/ARM-software/CMSIS_6' },
          { title: 'RISC-V ISA manual', url: 'https://github.com/riscv/riscv-isa-manual' },
          {
            title: 'eCTF 2026 reference design: firmware.ld',
            url: 'https://github.com/ectfmitre/2026-ectf-insecure-example/blob/release/firmware/firmware.ld',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A raw Cortex-M image starts with the words 0x20002000, 0x08000145. What do they tell you?',
        kind: 'arch',
        choices: [
          {
            t: 'Stack top at 0x20002000; the reset handler is Thumb code at 0x08000144',
            ok: true,
            why: `The first word is the initial stack pointer. The second is the reset vector, and its low bit is the Thumb marker, so you clear it to get the handler's address.`,
          },
          {
            t: 'The image is 0x20002000 bytes long and its checksum is 0x08000145',
            why: `A Cortex-M vector table has no length field and no checksum field. The architecture fixes what its first two entries are.`,
          },
          {
            t: 'The reset handler starts at the odd address 0x08000145, in ARM state',
            why: `Thumb instructions are 2-byte aligned, so code never starts at an odd address. The low bit is a state flag and isn't part of the address.`,
          },
        ],
      },
      {
        q: "In Thumb disassembly you see `ldr r0, [pc, #8]` and, after the function's return, a `.word 0x40004400`. What is the word?",
        kind: 'code',
        choices: [
          {
            t: 'A literal-pool constant: an address the function loads',
            ok: true,
            why: `Thumb can't fit a 32-bit constant into one instruction. So the compiler stores the constant after the function and loads it PC-relative, which means from an address counted from the current instruction.`,
          },
          {
            t: 'A 32-bit instruction that the core executes after the return',
            why: `Nothing falls through a return. The bytes after one are either the next function or data.`,
          },
          {
            t: "The function's return value, stored where the caller can find it",
            why: `Return values are produced in r0 while the program runs. This word is a fixed constant in the image.`,
          },
        ],
      },
      {
        q: 'Without reading any code, how can you tell that an image implements SHA-256?',
        kind: 'security',
        choices: [
          {
            t: "It contains the algorithm's round-constant table",
            ok: true,
            why: `Standard algorithms use published constants. Those constants appear word for word in any implementation that doesn't compute them at run time.`,
          },
          {
            t: 'It contains the string "SHA-256" somewhere in its read-only data',
            why: `An implementation doesn't need any such string. If it's missing, that proves nothing, and if it's there, it might only be a log message.`,
          },
          {
            t: 'Part of the image has high entropy, as hash code always does',
            why: `High entropy points to compressed or encrypted data. It doesn't identify an algorithm.`,
          },
        ],
      },
      {
        q: "Why add a RAM block and a peripheral block to Ghidra's memory map for a raw flash image?",
        kind: 'concept',
        choices: [
          {
            t: 'So references to variables and registers resolve to real memory',
            ok: true,
            why: `The file only contains flash. The code refers to RAM and peripherals constantly, so the tool has to know those addresses exist.`,
          },
          {
            t: 'So that Ghidra can run the firmware and record what it does',
            why: `Static analysis doesn't execute anything. The blocks only describe the address space.`,
          },
          {
            t: 'Because importing a raw binary fails unless every region is declared',
            why: `The import succeeds with only the file's block. What you lose is readability: the analysis is much harder to follow.`,
          },
        ],
      },
      {
        q: 'You want to find the code that decides whether a PIN is accepted. Which approach is usually fastest?',
        kind: 'security',
        choices: [
          {
            t: 'Find the "denied" message string and follow its cross-references back',
            ok: true,
            why: `A message the user sees is tied to the decision that prints it, and cross-references take you straight there.`,
          },
          {
            t: 'Read the decompiled code from the reset handler onward, in order',
            why: `That path goes through all the start-up and library code before it reaches application logic, which may be thousands of functions later.`,
          },
          {
            t: 'Search for the instruction `cmp`, since every check uses one',
            why: `Compare instructions occur in almost every function, so the search returns most of the program.`,
          },
        ],
      },
      {
        q: "A compare function's loop has a `bne` out of the loop immediately after comparing two bytes. What property does that give the function?",
        kind: 'security',
        choices: [
          {
            t: 'Its run time depends on how many leading bytes match',
            ok: true,
            why: `That branch is an early exit. It ends the loop at the first mismatch, so a guess with a longer correct prefix takes measurably longer.`,
          },
          {
            t: 'It is constant-time, since every byte is compared before returning',
            why: `Every byte is compared only if all of them match. On a mismatch, the remaining bytes are never examined.`,
          },
          {
            t: 'It returns the wrong result for strings of different lengths',
            why: `The branch changes when the loop ends. It doesn't change the answer, which is still computed correctly.`,
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 13
  {
    id: 'dbg-boot-analysis',
    title: 'Analysing a boot chain: what does each stage check?',
    minutes: 45,
    summary:
      'A structured way to examine the ROM, bootloader and application stages of a boot chain. You apply it to your own designs and to the course platforms.',
    skills: ['dbg-boot-analyse'],
    blocks: [
      `## What boot-chain analysis establishes

In the last lesson a reset vector that wasn't at the start of flash told you a bootloader ran first. Most devices start that way: a small program runs, loads a bigger one, and that one may load another. A **boot chain** is that sequence of programs, each of which loads the next.

The security of the chain depends on every hand-off holding at once. If one stage checks nothing, or checks the wrong thing, the chain is broken no matter how strong the other stages are.

So the question boot-chain analysis answers is: what does each stage check before it hands over?

A claim of "secure boot" doesn't answer that. Neither does a boot log that says \`image ok, booting\`. A CRC and a digital signature both produce the word "ok", and they protect against completely different things.

You need the answer in two roles. As a designer, you must be able to give it for your own device. As an analyst, the answer tells you where a boot chain is weak.`,
      `## Five questions to ask of each stage

To make the analysis systematic, you ask the same five questions of every stage. For each one (ROM, each bootloader, the application) write down:

1. **Where does it live, and who can change it?** Mask ROM is fixed when the chip is made and cannot be changed. Flash can be changed, by whoever has write access.
2. **What does it load next, and from where?** The answer might be an address, a partition, or a slot chosen by a flag.
3. **What does it check before jumping?** The possibilities, roughly from weakest to strongest: nothing; a magic number; a length; a checksum or CRC; a hash compared with a stored value; a MAC (message authentication code, a check value made with a secret key); a signature; a version number.
4. **Against what trusted data?** Every check compares the image with something, and you need to know whether the attacker can change that something. A checksum is compared with a value stored *next to the image*, which an attacker changes at the same time. A signature is checked against a **public key**, and that key must itself be anchored somewhere the attacker cannot write: ROM, eFuse, or a previous verified stage.
5. **What happens on failure?** The stage might halt, retry, fall back to another image, or enter a recovery or download mode. Failure paths are code too, and they are often less tested.

Question 4 is the one people skip. A check is only as good as the thing it compares against, which is called the **trust anchor**.

Then ask two questions about the chain as a whole:

- **Is the thing checked the thing executed?** Suppose a stage verifies an image in one place and then runs a copy from another. Or suppose it verifies, then re-reads from storage that can change in between. In both cases the check can be bypassed.
- **Can an old, validly signed image be installed?** An old release still carries a valid signature. Without **rollback protection** (a monotonic version counter, meaning one that only ever counts up, kept in protected storage), an attacker reinstalls a release with a known bug.

### What each kind of check proves

Question 3 listed several kinds of check. They aren't equally strong, and the table shows where each one stops. Read the middle two columns as "does it catch an accident?" and "does it catch an attacker?".

| Check | Detects accidental corruption | Detects deliberate modification | Needs a secret on the device |
|---|---|---|---|
| Magic number, length | Barely | No | No |
| Checksum / CRC | Yes | **No**: recomputed in seconds | No |
| Plain hash stored with the image | Yes | **No**: replaced along with the image | No |
| Hash compared with a value in protected storage | Yes | Yes, for that one image | No |
| MAC (HMAC, CMAC) | Yes | Yes | **Yes**, a symmetric key, which must be unreadable |
| Digital signature | Yes | Yes | No: only a public key, which need not be secret but must be unmodifiable |`,
      {
        t: 'figure',
        caption:
          'The same three stages with two kinds of check (illustrative). In the top chain the reference values sit in writable flash; in the bottom chain, which follows the ESP32 Secure Boot V2 pattern described below, every check traces back to the eFuse anchor.',
        svg: `<svg viewBox="0 0 700 262" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Two boot chains compared: one checked with a CRC stored beside the image, one with signatures anchored in eFuse">
<defs>
<marker id="dbgc-f4-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--bad)"/></marker>
<marker id="dbgc-f4-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--ok)"/></marker>
</defs>
<text x="20" y="24" font-weight="600" fill="currentColor">Checked against values stored beside the image</text>
<rect x="20" y="38" width="130" height="56" rx="4" fill="var(--surface)" stroke="currentColor"/>
<text x="85" y="71" text-anchor="middle" fill="currentColor">Mask ROM</text>
<rect x="240" y="38" width="180" height="56" rx="4" fill="var(--bad-soft)" stroke="var(--bad)"/>
<text x="330" y="71" text-anchor="middle" fill="currentColor">Bootloader in flash</text>
<rect x="520" y="38" width="170" height="56" rx="4" fill="var(--bad-soft)" stroke="var(--bad)"/>
<text x="605" y="71" text-anchor="middle" fill="currentColor">Application in flash</text>
<line x1="150" y1="66" x2="234" y2="66" stroke="var(--bad)" stroke-width="2" marker-end="url(#dbgc-f4-bad)"/>
<line x1="420" y1="66" x2="514" y2="66" stroke="var(--bad)" stroke-width="2" marker-end="url(#dbgc-f4-bad)"/>
<text x="195" y="116" text-anchor="middle" fill="currentColor">no check</text>
<text x="470" y="116" text-anchor="middle" fill="currentColor">CRC in app header</text>
<text x="20" y="156" font-weight="600" fill="currentColor">Each check traced to an anchor in eFuse</text>
<rect x="20" y="170" width="130" height="56" rx="4" fill="var(--surface)" stroke="currentColor"/>
<text x="85" y="203" text-anchor="middle" fill="currentColor">Mask ROM</text>
<rect x="240" y="170" width="180" height="56" rx="4" fill="var(--ok-soft)" stroke="var(--ok)"/>
<text x="330" y="203" text-anchor="middle" fill="currentColor">Bootloader in flash</text>
<rect x="520" y="170" width="170" height="56" rx="4" fill="var(--ok-soft)" stroke="var(--ok)"/>
<text x="605" y="203" text-anchor="middle" fill="currentColor">Application in flash</text>
<line x1="150" y1="198" x2="234" y2="198" stroke="var(--ok)" stroke-width="2" marker-end="url(#dbgc-f4-ok)"/>
<line x1="420" y1="198" x2="514" y2="198" stroke="var(--ok)" stroke-width="2" marker-end="url(#dbgc-f4-ok)"/>
<text x="195" y="248" text-anchor="middle" fill="currentColor">signature, eFuse digest</text>
<text x="470" y="248" text-anchor="middle" fill="currentColor">signature, same anchor</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A bootloader hashes the image in external flash and verifies its signature. Then it reads the image from flash a second time to copy it into RAM and run it. Which chain-wide question does this design fail?',
            kind: 'security',
            choices: [
              {
                t: 'Is the checked data the executed data?',
                ok: true,
                why: `Between the check and the second read, the flash contents can change. The bytes that run need not be the bytes that were verified.`,
              },
              {
                t: 'Can an old, validly signed image be installed again?',
                why: `Rollback depends on a version record, and nothing in the description mentions one either way. The flaw described is the second read.`,
              },
              {
                t: 'Can an attacker rewrite the trust anchor itself?',
                why: `The description doesn't say where the public key lives. The flaw shown is in what happens after a successful check.`,
              },
            ],
          },
        ],
      },
      `## On real hardware: the course platforms

Let's put those questions to the chips you're working with.

### ESP32 family

An ESP32 boots in three stages:

1. **ROM bootloader** (mask ROM). It reads the strapping pins to choose between serial download and normal boot. Then it loads the second-stage bootloader from flash offset \`0x1000\` (original ESP32) or \`0x0\` (S3, C3, C6).
2. **Second-stage bootloader** (flash). It reads the partition table at \`0x8000\`, chooses an application partition (factory or an OTA slot), loads its segments and jumps.
3. **Application.**

What gets checked along the way depends on whether secure boot is enabled.

Without secure boot, the only checks are the image format's checksum and the optional appended SHA-256. Those detect corruption. They do not authenticate anything.

With **Secure Boot V2**, each stage verifies a signature on the next. The ROM verifies the second-stage bootloader's signature using a public-key digest held in eFuse, and the bootloader verifies the application the same way. That eFuse digest is the trust anchor, because an attacker can't rewrite it.

The details vary by chip. The scheme is RSA-PSS with an RSA-3072 key on the original ESP32, the S3 and the C3. The ESP32-C6 offers RSA-3072 or ECDSA P-256. Secure Boot V2 is available on the original ESP32 from chip revision v3.0 and on the ESP32-C3 from v0.3. The older V1 scheme applies to earlier ESP32 revisions and works differently.

Flash encryption is a separate feature that provides confidentiality. The two are designed to be used together.

### MSPM0L2228

On this chip the ROM boot code runs first and reads the **NONMAIN** configuration (BCR and BSL settings). That configuration sets the debug policy, how the bootloader is invoked, the mass-erase policy, and whether to perform an application integrity check (CRC, hash, or none).

How strong is that integrity check? The TRM describes the BCR's own check as a 32-bit CRC of application flash (SLAU847F, section 1.4.2). A CRC detects corruption. An attacker who can write flash can recompute it, so it is not an authenticity check.

For authenticity, TI also provides **Customer Secure Code**, an MCUboot-based stage. It verifies images with ECDSA P-256 and SHA-256, configures the flash firewalls and key store, and supports rollback protection. TI's guide states that it does not by itself guarantee a complete secure-boot implementation: it is a component to be integrated and evaluated.

### MAX78000

The device header shows ROM at address 0 and application flash from \`0x1000_0000\`. What the ROM offers by way of secure boot depends on the part variant, so consult the datasheet and user guide.

This course has verified only that a serial boot ROM interface exists (from MITRE's 2025 procedure). The secure-boot variants are unverified here.

### eCTF boards

On the competition boards, your firmware never sits at the start of flash. The reference linker scripts show the layout:

- For 2024 and 2025 (MAX78000FTHR), a MITRE bootloader is at \`0x1000_0000\` (length \`0xE000\`) and team firmware is at \`0x1000_E000\`.
- For 2026 (MSPM0L2228), the bootloader is at \`0x0000_0000\` (length \`0x6000\`) and team firmware is at \`0x0000_6000\`.

In each case your firmware is a **second stage** behind code you do not control. Read that year's rules for what that bootloader checks and allows. Do not assume.

The rules describe the bootloader's outside behaviour. In 2026, for example, the attack-phase bootloader loads encrypted \`.prot\` images and "functions as a CSC". What it verifies internally is not published.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Enabling secure boot on a board you can lose',
        md: `On an ESP32, Secure Boot V2 depends on a public-key digest held in eFuse, and an eFuse can't be un-burned. From then on the ROM accepts only a bootloader signed with the matching private key. As the previous lesson noted, enabling secure boot also sets the JTAG-disable eFuses.

- Back up the private signing key before you enable anything. Without it you can never sign another bootloader that this chip will run.
- Enable it first on a development board. Confirm that a signed update boots and that an unsigned one is refused.
- Plan how you will update the device without JTAG before you enable it.
- Read the ESP-IDF Secure Boot V2 guide for your exact chip and revision. The scheme and the revisions that support it differ, as listed above.
- On an MSPM0, treat NONMAIN writes with the same care. The previous lesson's warning about closing every path applies.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A product enables Secure Boot V2 on an ESP32 but not flash encryption. Someone reads its external flash chip with a clip. What do they get?',
            kind: 'security',
            choices: [
              {
                t: 'Plaintext firmware and data',
                ok: true,
                why: `Secure boot decides what is allowed to run; it hides nothing. Confidentiality comes from flash encryption, which is off here, so the stored bytes are readable.`,
              },
              {
                t: 'Ciphertext, since secure boot encrypts each stage',
                why: `Secure boot checks signatures. Encrypting the stored bytes is the job of flash encryption, a separate feature.`,
              },
              {
                t: 'Nothing: secure boot blocks reads of the flash chip',
                why: `The clip talks to the flash chip directly. No setting inside the processor takes part in that path.`,
              },
            ],
          },
        ],
      },
      {
        t: 'widget',
        name: 'boot-sequence',
        props: { platform: 'esp32' },
        caption:
          'Step through the stages one at a time. For each one, note where it is stored and what it verifies before it hands over.',
      },
      `## Worked example: reading an updater's behaviour

Let's apply the five questions to a small updater, using only what an image and a console reveal. The numbers are those of this app's synthetic \`updater.bin\`, the image you audited at the end of the last lesson.

**First, collect the evidence from the image**

- There's a vector table at the image base, and the reset vector points to a spot a short way past it. So the image is linked at the start of flash: this *is* the first stage after ROM.
- The strings include a version banner, \`waiting for image header\`, \`bad image magic\`, \`ecdsa-p256-sha256 signature check failed\` and \`signature ok, booting application\`.
- The SHA-256 constant table is present.
- There's a 65-byte block beginning \`0x04\`, preceded by the tag \`PKEY\`. That's an uncompressed P-256 public key.

**Now answer the five questions**

1. *Where does it live, and who can change it?* It's in flash at the base. Anyone who can write flash can replace the updater itself, unless a ROM stage verifies it or the region is write-protected. **This is the first thing to establish on a real product.**
2. *What does it load?* An application at a fixed address, behind a header.
3. *What does it check?* According to the strings: a magic number and a length bound, then a hash and a signature.
4. *Against what?* The embedded public key. That key is in the same flash as the updater, so it's exactly as trustworthy as the updater. If an attacker can rewrite one, they can rewrite the other.
5. *What happens on failure?* It prints a message and stops. The strings show no fallback image and no recovery mode. That's safe, but it means a failed update leaves a dead device.

**Then list what the evidence does not show**

Three things are still open. We don't know whether the signature covers the header fields (a signed body with an unsigned length field is a classic flaw). We don't know whether there's rollback protection (no version comparison message appears). And we don't know whether the verify function is correct.

Strings describe intent. Only the code and tests establish behaviour.`,
      {
        t: 'check',
        questions: [
          {
            q: 'Suppose this updater keeps a single application slot. Power is cut halfway through writing a new application. What happens at the next boot?',
            kind: 'security',
            choices: [
              {
                t: 'The check fails and the device stops',
                ok: true,
                why: `Half an image doesn't match its signature, and the strings show no fallback or recovery mode. The updater halts, and the device needs another way in.`,
              },
              {
                t: 'The old application runs again as a fallback',
                why: `With a single slot, the update was overwriting the old application. The strings show no second image to fall back to.`,
              },
              {
                t: 'The partial image boots, since its header is still intact',
                why: `The signature covers the image body, so a partly written image fails verification whatever the header says.`,
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Updating devices in the field',
        md: `An updater that halts on failure turns every interrupted update into a device someone has to recover by hand.

- Test the failure paths on a development unit: cut power during a write, send a truncated image, send one with a bad signature. Each should leave a device you can still recover.
- Prefer a design that keeps the old image until the new one has verified, such as two slots, and switch only after the check passes.
- Roll an update out to a few devices first, and widen it only when they come back healthy.`,
      },
      {
        t: 'predict',
        q: "A bootloader computes a CRC-32 over the application and compares it with a CRC stored in the application's header. An attacker with flash write access modifies the application. What happens at the next boot?",
        choices: [
          {
            t: 'The bootloader rejects the image, because the CRC no longer matches',
            why: `That would be true for accidental corruption. Here someone is changing the image on purpose, and they have write access to everything the bootloader compares.`,
          },
          {
            t: 'It boots, provided the attacker also updated the stored CRC',
            ok: true,
            why: `A CRC is a public function of the data, so anyone can compute it. And the reference value sits next to the image, in storage the attacker can write.`,
          },
          {
            t: 'The bootloader erases the flash',
            why: `Nothing in the description says the bootloader erases anything. All it does is compare two values that both sit in writable flash.`,
          },
        ],
        reveal: `Integrity against **accidents** and integrity against **adversaries** are different properties. A CRC gives you the first one only.

For the second, the reference value has to be something the attacker can't produce (a signature or MAC) or can't write (a hash in protected storage).

So when you read "image verified" in a log, find out which kind of check it was.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Verifying one thing and running another',
        md: `Here's how this mistake usually happens. A bootloader reads the image length from the header, hashes that many bytes, verifies the signature, and then jumps to the image. Every step looks right. But the code in the image then reads beyond the signed length, or uses header fields that the signature didn't cover.

A second version: the bootloader verifies the image in slot A, and a flag later makes it boot slot B.

The fix has two parts. Make the signature cover **everything** the next stage depends on, including version, length, load address and any configuration. And execute exactly the bytes that were verified.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Signature or MAC for firmware authentication?',
        md: `Both detect deliberate modification, so the choice comes down to which key the device has to hold.

A MAC is small and fast. But the device must hold the same secret key that creates valid images. So one extracted device lets an attacker sign firmware for all of them.

A signature needs only a public key on the device. If someone extracts it, they get nothing that can sign.

Prefer signatures for firmware authenticity whenever the chip can afford the verification. Use MACs where both ends are trusted and the key is per-device and hardware-protected.`,
      },
      {
        t: 'worked',
        title: 'Finding the weak hand-off in a three-stage chain',
        problem: `A design on a board you own: the mask ROM verifies the bootloader's signature against a key digest in eFuse. The bootloader then checks the application with a CRC-32 stored in the application's header. The application holds the device's cloud credentials, and flash is writable over the update interface. Apply the five questions and find where the chain breaks.`,
        steps: [
          {
            ask: 'Is the ROM to bootloader hand-off sound?',
            md: `It checks a signature (question 3) against a digest in eFuse (question 4), which nobody can rewrite. This hand-off is sound.`,
          },
          {
            ask: 'And the bootloader to application hand-off?',
            md: `It checks a CRC whose reference value sits in the application header, in writable flash. Anyone who can write the application can recompute the CRC, so this hand-off detects corruption only.`,
          },
          {
            ask: 'So what can an attacker with flash write access do?',
            md: `Replace the application and its CRC with their own. The bootloader, although it was verified itself, accepts the new application, and the attacker's code runs on the device that holds the credentials.`,
          },
          {
            ask: 'What is the smallest fix?',
            md: `Make the bootloader verify a signature on the application, using a public key built into the bootloader image. The ROM already verifies the bootloader, so that key is anchored too: changing it means getting a modified bootloader past the ROM's check.`,
          },
          {
            ask: 'How do you confirm the fix without risking a product?',
            md: `On a development unit, flash an application with a correct CRC and no valid signature, and check that the bootloader refuses it. Then check that a correctly signed update still boots.`,
          },
        ],
        takeaway: `The chain breaks at the CRC between bootloader and application, and a signature check with a key inside the verified bootloader closes it. A key embedded in a stage is a valid anchor only when something the attacker can't change has verified that stage. The exercise below shows the opposite case.`,
      },
      {
        t: 'widget',
        name: 'secure-boot-chain',
        props: { platform: 'generic' },
        caption:
          'Try tampering with a stage, swapping a key and rolling back a version. Each time, see which stage stops the boot, if any does.',
      },
      {
        t: 'exercise',
        prompt: `A device has three stages: mask ROM → bootloader in flash → application in flash. The ROM does not verify the bootloader. The bootloader verifies the application's ECDSA signature with a public key stored in the bootloader's own flash region. Flash is writable through an unlocked debug port. Which single stage would an attacker replace to run arbitrary code, and why does the signature check not stop them? Name the stage.`,
        hints: [
          'Go through the stages one by one and ask of each: who verifies *it*?',
          'Look at where the public key is kept. The key and the code that uses it are stored in the same writable place.',
        ],
        answer: {
          type: 'text',
          accept: ['[Bb]ootloader', '[Ss]econd[- ]stage', '[Ss]tage 2'],
          nudge: 'Ask yourself which stage gets loaded without anything checking it first.',
        },
        solution: `The **bootloader**. Nothing verifies it, and the unlocked debug port lets an attacker write flash. So they have two options. They can replace the bootloader with one that skips verification. Or they can leave the code alone, replace the embedded public key with their own, and sign their own application.

The signature check itself is sound. The weakness is its trust anchor, which isn't anchored to anything the attacker can't write.

There are two fixes. Have the ROM verify the bootloader against a key or digest in immutable storage (this is what ESP32 Secure Boot V2 does with eFuse). Or make the bootloader region permanently write-protected and lock the debug port.

Then verify the fix by attempting the replacement on a production-configured unit.`,
      },
      {
        t: 'worked',
        title: 'The five questions for an ESP32 second-stage bootloader',
        problem: `Using only what this lesson states about the ESP32 family, answer the five questions for the second-stage bootloader on an original ESP32 (revision v3.0 or later) with Secure Boot V2 enabled. Mark anything you would still have to confirm on your own board.`,
        steps: [
          {
            ask: 'Where does it live, and who can change it?',
            md: `In flash at offset 0x1000. Anyone with flash write access can change the bytes, but the ROM verifies the bootloader before running it, so a changed bootloader is refused.`,
          },
          {
            ask: 'What does it load next, and from where?',
            md: `It reads the partition table at 0x8000 and picks an application partition: factory or an OTA slot.`,
          },
          {
            ask: 'What does it check, and against what?',
            md: `The application's signature (RSA-PSS with an RSA-3072 key on this chip), verified the same way the ROM verified the bootloader. The trust anchor is the public-key digest in eFuse.`,
          },
          {
            ask: 'What happens on failure?',
            md: `This lesson doesn't say. Record it as unknown, then look it up in the ESP-IDF Secure Boot V2 guide or observe it on a development board with a deliberately unsigned image.`,
          },
          {
            ask: 'What about the chain as a whole?',
            md: `Whether rollback is prevented, and which download and debug paths remain open (the previous lesson's table), don't follow from secure boot alone. Mark both as still to be established.`,
          },
        ],
        takeaway: `Four answers come from documented behaviour, and the failure path and the chain-wide questions are open. Marking such gaps explicitly, with where you'll find the answer, is what turns a list of features into a boot analysis.`,
      },
      `## Harder application: write the boot analysis for a design

Now do a whole analysis yourself. Take one of the eCTF reference layouts, or a product of your own, and produce a one-page boot analysis with this structure. The columns are the five questions:

| Stage | Storage and who can write it | Loads | Checks | Trust anchor | On failure |
|---|---|---|---|---|---|
| ROM | | | | | |
| Bootloader | | | | | |
| Application | | | | | |

Below the table, answer the questions about the chain as a whole:

- Is the checked data the executed data?
- Is rollback possible?
- Which debug and download paths remain open at each stage?
- What secrets are present in each stage's image?

For every cell, record your evidence: a line in a linker script, a vendor document, an observed boot-log line, or a test you ran. Mark anything you have assumed. Where the answer for an eCTF bootloader is defined by the rules and not by the public repository, cite the rules page and do not guess.

An analysis in this form has two uses. You can put it straight into a design document as the boot section. It's also the checklist an attacker would work through.`,
      {
        t: 'refs',
        items: [
          {
            title: 'ESP-IDF: Secure Boot V2',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/secure-boot-v2.rst',
          },
          {
            title: 'ESP-IDF: Secure Boot V1 (original ESP32 before revision v3.0)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/secure-boot-v1.rst',
          },
          {
            title: "TI MSPM0 SDK: Customer Secure Code user's guide",
            url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/docs/english/middleware/boot_manager/doc_guide/_sources/doc_guide-srcs/customer_secure_users_guide.rst.txt',
          },
          {
            title: 'eCTF 2024 reference design: firmware.ld',
            url: 'https://github.com/mitre-cyber-academy/2024-ectf-insecure-example/blob/master/application_processor/firmware.ld',
          },
          {
            title: 'eCTF 2026 reference design: firmware.ld',
            url: 'https://github.com/ectfmitre/2026-ectf-insecure-example/blob/release/firmware/firmware.ld',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A boot log prints "CRC OK, booting". What has been established?',
        kind: 'security',
        choices: [
          {
            t: 'Probably not corrupted by accident; nothing about who produced it',
            ok: true,
            why: `A CRC detects random errors. Anyone who modifies the image can recompute it, so it tells you nothing about the image's source.`,
          },
          {
            t: 'The image was produced by the manufacturer and not altered since',
            why: `To show who produced an image, you need a secret that only the manufacturer holds, as in a signature. A CRC involves no secret.`,
          },
          {
            t: 'The image is the latest version the bootloader knows about',
            why: `A CRC says nothing about version. To keep old images out, you need a version counter in protected storage.`,
          },
        ],
      },
      {
        q: 'Why is it acceptable for a firmware image to contain a public key in plain view?',
        kind: 'security',
        choices: [
          {
            t: 'It only verifies; what matters is that it cannot be replaced',
            ok: true,
            why: `It doesn't matter who reads a public key. It matters a great deal who can change it, because whoever controls the key controls what is accepted.`,
          },
          {
            t: 'It is not acceptable: all keys must be encrypted in the image',
            why: `This applies the rule for secret keys to a key that is public by design. Encrypting it would add nothing.`,
          },
          {
            t: 'Public keys are too long and random to be recognised in a dump',
            why: `They're easy to recognise by their format. You did it yourself with the 65-byte point that starts with 0x04. Being hard to spot isn't the reason.`,
          },
        ],
      },
      {
        q: "On an ESP32 with Secure Boot V2, what anchors the trust in the second-stage bootloader's signature?",
        kind: 'arch',
        choices: [
          {
            t: 'A digest of the public key held in eFuse, checked by the mask ROM',
            ok: true,
            why: `The ROM can't be modified and eFuses can't be rewritten. So the key that verifies the bootloader is fixed for the life of the chip.`,
          },
          {
            t: 'The public key stored in the partition table, read by the ROM',
            why: `The partition table is ordinary flash content. It's read by the second stage, which by then has already been verified.`,
          },
          {
            t: 'A checksum in the image header, verified before the jump',
            why: `The header checksum is an integrity check against corruption. It involves no key.`,
          },
        ],
      },
      {
        q: 'A signed image format signs only the code, not the header that contains the length and load address. Why is that a weakness?',
        kind: 'security',
        choices: [
          {
            t: 'Header fields can be altered without invalidating the signature',
            ok: true,
            why: `The bootloader uses those fields to decide how to load the image. If they're unsigned, the attacker controls them, and they become attacker-controlled inputs to the bootloader.`,
          },
          {
            t: 'The signature will be too short to be secure against forgery',
            why: `The algorithm fixes the size of a signature. It doesn't depend on how much data is covered.`,
          },
          {
            t: 'Headers cannot be hashed, so the bootloader has to skip them entirely',
            why: `Any bytes can be hashed. Leaving them out is a design choice, and here it's a poor one.`,
          },
        ],
      },
      {
        q: 'What does rollback protection require that a signature check alone does not provide?',
        kind: 'security',
        choices: [
          {
            t: 'A monotonic version value that the attacker cannot rewind or erase',
            ok: true,
            why: `An old release still has a valid signature. The only thing that can reject it is a record of the minimum acceptable version.`,
          },
          {
            t: 'A longer signing key, so old signatures stop verifying',
            why: `Key length makes forgery harder. An old genuine image doesn't need forging.`,
          },
          {
            t: 'Encrypting the firmware, so old images cannot be replayed',
            why: `Encryption hides what's in the image. An old image that is encrypted and signed would still be accepted.`,
          },
        ],
      },
      {
        q: 'On the 2026 eCTF MSPM0L2228 layout, team firmware is linked at 0x00006000. What does that imply for how your vector table is used?',
        kind: 'arch',
        choices: [
          {
            t: 'A bootloader at address 0 runs first and hands over to your image',
            ok: true,
            why: `The core takes its reset vector from the start of flash, and the bootloader occupies that. So your image only runs when that bootloader enters it.`,
          },
          {
            t: 'The core reads its reset vector from 0x6000 on this chip instead of from 0',
            why: `At reset a Cortex-M0+ takes its initial vectors from the start of the vector table, which is address 0 here. The linker script puts something other than your image there.`,
          },
          {
            t: 'Nothing: the offset is only a linker convention',
            why: `The offset reflects what is really in flash. If code linked for 0x6000 were placed at 0, every absolute address in it would be wrong.`,
          },
        ],
      },
    ],
  },
];

const glossary: GlossaryTerm[] = [
  {
    term: 'ELF',
    def: 'Executable and Linkable Format. It is the build output that holds everything about your program: code, data, load addresses, symbols and debug information.',
  },
  {
    term: 'Section',
    def: 'A named region of an ELF, such as `.text`, `.rodata`, `.data`, `.bss` or one of the debug sections. Sections are the view of the file that the linker and debugger use.',
  },
  {
    term: 'Segment (program header)',
    def: "A loader's view of an ELF. Each segment says which bytes, at which file offset, are to be placed at which memory address. One segment may contain several sections.",
  },
  {
    term: '.bss',
    def: 'The section for writable data that starts out as zero. It has a size and a RAM address but no bytes in the image, because the startup code clears that RAM instead.',
  },
  {
    term: 'LMA and VMA',
    def: 'The load address and the run (virtual) address of a section: where its bytes are stored, and where the code expects to find them. For `.data` in firmware, the LMA is in flash and the VMA is in RAM.',
  },
  {
    term: 'Symbol table',
    def: 'The ELF table that maps names to addresses and sizes. `strip` removes it, and it is never present on the device.',
  },
  {
    term: 'DWARF',
    def: 'The debug-information format in ELF files. It records source lines, types and where variables are kept, which is what lets a debugger show you your own code.',
  },
  {
    term: 'Raw binary (.bin)',
    def: 'The bytes of an image in address order, with no addresses or metadata. Because it carries no address, you must flash it at the address it was linked for.',
  },
  {
    term: 'Intel HEX',
    def: 'A text format made of records. Each record has a length, an address, a type, some data, and a checksum chosen so that the bytes of the record sum to zero.',
  },
  {
    term: 'S-record',
    def: "Motorola's text firmware format. It does the same job as Intel HEX, with record types S0 to S9.",
  },
  {
    term: 'objcopy',
    def: 'The binutils tool that converts between object formats. You use it, for example, to turn an ELF into a raw binary or an Intel HEX file.',
  },
  {
    term: 'ESP32 application image',
    def: "Espressif's boot format, which esptool produces from the ELF. It has a header starting with 0xE9, then load segments, a checksum and an optional SHA-256.",
  },
  {
    term: 'Partition table',
    def: 'On ESP-IDF systems, a table (at default offset 0x8000) that lists the flash regions for applications and data.',
  },
  {
    term: 'Date code',
    def: 'A marking on an IC package that gives the date the chip was made, commonly written as YYWW (year and week).',
  },
  {
    term: 'JEDEC ID',
    def: 'The three bytes an SPI flash returns when you send it command 0x9F: manufacturer, type and capacity.',
  },
  {
    term: 'Readout protection',
    def: 'A chip configuration that stops flash being read through the debug port or bootloader. Its name and its exact meaning differ from vendor to vendor.',
  },
  {
    term: 'NONMAIN',
    def: 'The configuration memory of an MSPM0. It holds the boot (BCR) and bootstrap-loader (BSL) settings, including the debug access policy.',
  },
  {
    term: 'eFuse',
    def: 'Bits in a chip that can be programmed once and never changed back. Espressif chips use them for keys and for irreversible security settings.',
  },
  {
    term: 'Flash encryption',
    def: 'Transparent encryption of the contents of external flash, with a key held in the processor. Because of it, a raw read of the flash chip yields ciphertext.',
  },
  {
    term: 'Vector table',
    def: 'The table of exception handler addresses at the start of a Cortex-M image. Entry 0 is the initial stack pointer and entry 1 is the reset handler.',
  },
  {
    term: 'Thumb bit',
    def: 'Bit 0 of a Cortex-M code address. It is set in every valid function pointer and vector, and it is not part of the address, so you clear it to find where the code is.',
  },
  {
    term: 'Literal pool',
    def: 'A block of constants that the compiler places after a Thumb function, and that the function loads PC-relative. It is data sitting inside the code region.',
  },
  {
    term: 'Entropy (of data)',
    def: 'A measure of how random bytes look. Compressed and encrypted regions are near the maximum, and code and text are lower.',
  },
  {
    term: 'Cross-reference',
    def: 'A record, kept by a disassembler, of which code refers to a given address. It is the main way you move around in reverse engineering.',
  },
  {
    term: 'Ghidra',
    def: 'An open-source reverse-engineering suite. It has a disassembler and a decompiler for many architectures.',
  },
  {
    term: 'Decompiler',
    def: 'A tool that reconstructs approximate C from machine code. Treat its output as a reading aid, because it is not the original source.',
  },
  {
    term: 'Trust anchor',
    def: 'The data that a verification ultimately depends on, such as a key digest in ROM or eFuse. The attacker must not be able to modify it.',
  },
  {
    term: 'Rollback protection',
    def: 'Refusing firmware that is validly signed but older than what is installed. It works by keeping a version counter in protected storage.',
  },
  {
    term: 'Chain of trust',
    def: 'A boot sequence in which each stage verifies the next before running it. It has to start from a first stage that cannot be changed.',
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'Firmware crashes immediately after flashing a .bin',
    area: 'Firmware files',
    causes:
      'There are two likely causes. Either the binary was written at an offset other than the address it was linked for, or it is an image format the boot ROM does not expect.',
    fix: "Flash the ELF or HEX instead, so the tool uses the addresses stored in the file. If you have to use the .bin, check the linker script's flash origin against the offset you flash at.",
  },
  {
    symptom: 'The .bin is megabytes or gigabytes larger than expected',
    area: 'Firmware files',
    causes:
      'A loadable section has an address far from the rest (for example, a section with a RAM address that is marked as loadable). A .bin has to cover everything in one piece, so objcopy filled the gap.',
    fix: 'Look at the output of `readelf -l` to find the stray section. Then fix the linker script so that RAM sections have flash load addresses, or exclude the section with `objcopy -R`.',
  },
  {
    symptom: 'objdump prints "unknown architecture" or nonsense instructions',
    area: 'Firmware files',
    causes:
      "Either the host's objdump does not know the target's instruction set, or you are disassembling a raw binary without telling it the architecture.",
    fix: 'Use the prefixed tool (`arm-none-eabi-objdump`) or `llvm-objdump`. For a raw file, give the machine and the base address explicitly.',
  },
  {
    symptom: 'esptool cannot connect to the chip',
    area: 'Extraction',
    causes:
      'There are four things to rule out: the chip is not in download mode, the wrong port is selected, a terminal program is holding the port, or download mode is disabled.',
    fix: 'Hold the boot button (GPIO0 low on the original ESP32) while you reset the chip. Close any other serial programs, and check the port name.',
  },
  {
    symptom: 'A flash dump shows no strings and no recognisable headers',
    area: 'Extraction',
    causes: 'Flash encryption is enabled, or you read the wrong region or the wrong size, or the data is compressed.',
    fix: "First see whether the bytes are 0xFF (erased) or look random. Then confirm your offsets against the partition table, and check the device's security configuration.",
  },
  {
    symptom: 'Ghidra shows no cross-references to any string',
    area: 'Reverse engineering',
    causes: 'Either the base address is wrong, or you chose the wrong language variant (Arm instead of Thumb).',
    fix: 'Derive the base from the vector table and rebase the memory block. Select the Cortex/Thumb variant, then re-run auto-analysis.',
  },
  {
    symptom: 'Disassembly turns into garbage partway through a function',
    area: 'Reverse engineering',
    causes:
      'There is a literal pool or a data table inside the code region, and the disassembler is decoding it as instructions.',
    fix: 'Mark those bytes as data (pointer or word). To find where the pool starts, look at the PC-relative loads in the code before it, because they point into it.',
  },
];

const refs: Reference[] = [
  {
    org: 'NSA',
    title: 'Ghidra software reverse engineering suite',
    url: 'https://github.com/NationalSecurityAgency/ghidra',
  },
  {
    org: 'Espressif',
    title: 'esptool: serial bootloader utility and image tools',
    url: 'https://github.com/espressif/esptool',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF security guides (secure boot, flash encryption)',
    url: 'https://github.com/espressif/esp-idf/tree/v6.1/docs/en/security',
  },
  {
    org: 'Texas Instruments',
    title: "MSPM0 SDK: Customer Secure Code user's guide",
    url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/docs/english/middleware/boot_manager/doc_guide/_sources/doc_guide-srcs/customer_secure_users_guide.rst.txt',
  },
  { org: 'RISC-V', title: 'RISC-V ISA manual', url: 'https://github.com/riscv/riscv-isa-manual' },
  {
    org: 'MITRE',
    title: 'eCTF reference designs 2016–2025',
    url: 'https://github.com/mitre-cyber-academy',
    note: 'Look at the linker scripts: they show the bootloader and team flash regions for each year.',
  },
  { org: 'MITRE', title: 'eCTF 2026 insecure example', url: 'https://github.com/ectfmitre/2026-ectf-insecure-example' },
  {
    org: 'MITRE',
    title: 'eCTF 2026 rules: bootloader',
    url: 'https://rules.ectf.mitre.org/2026/system/bootloader.html',
    note: 'Covers the insecure and secure bootloaders, UniFlash and update mode.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2025 rules: bootloader',
    url: 'https://rules.ectf.mitre.org/2025/system/bootloader.html',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 L-Series Technical Reference Manual (SLAU847)',
    url: 'https://www.ti.com/lit/pdf/slau847',
    note: 'Section 1.4.2 covers boot configuration, SWD security levels and static write protection. Section 1.4.3 covers the bootstrap loader.',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0L222x, MSPM0L122x datasheet (SLASF94A)',
    url: 'https://www.ti.com/lit/ds/symlink/mspm0l2228.pdf',
  },
];

export default { skills, lessons, labs: [], glossary, troubleshooting, refs } satisfies SectionPart;
