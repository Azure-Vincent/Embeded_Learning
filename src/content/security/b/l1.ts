import { C, code, widget, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const BOUNDED_COPY = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

/* Copy src_len bytes into dst and terminate. Returns false, and leaves dst
 * untouched, if the result would not fit. */
bool copy_text(char *dst, size_t dst_size, const uint8_t *src, size_t src_len)
{
    if (dst == NULL || src == NULL || dst_size == 0u) {
        return false;
    }
    if (src_len >= dst_size) {          /* >= : one byte is reserved for '\0' */
        return false;                   /* reject; do not silently truncate   */
    }
    memcpy(dst, src, src_len);
    dst[src_len] = '\0';
    return true;
}
`;

const LINE_FIXED = C`
#include <stdbool.h>
#include <stddef.h>

#define LINE_MAX 32u

typedef struct {
    char   buf[LINE_MAX];
    size_t used;
    bool   overflowed;      /* the current line was too long; discard it at '\n' */
} line_rx_t;

/* Feed one received byte. Returns true when buf holds a complete line. */
bool line_rx_put(line_rx_t *rx, char ch)
{
    if (ch == '\n') {
        bool ok = !rx->overflowed;
        rx->buf[rx->used] = '\0';       /* used <= LINE_MAX - 1 is an invariant */
        rx->used = 0u;
        rx->overflowed = false;
        return ok;
    }
    if (rx->used < LINE_MAX - 1u) {     /* keep one byte for the terminator */
        rx->buf[rx->used++] = ch;
    } else {
        rx->overflowed = true;          /* remember, so a cut-off line is not obeyed */
    }
    return false;
}
`;

export default {
  id: 'sec-b-memory-safety',
  title: 'Memory-safety defects: buffer overflows',
  minutes: 50,
  summary:
    'You\'ll see why one missing length check lets input rewrite a flag or a return address, and learn how to prevent that, detect it and test for it.',
  skills: ['sec-b-find-overflow', 'sec-b-bounded-copy', 'sec-b-sanitizer-tests'],
  blocks: [
    {
      t: 'callout',
      kind: 'security',
      title: 'What this half of the section covers, and where you practise',
      md: `The next eight lessons go through the classes of weakness that embedded products suffer from, one class per lesson. The aim is that you can recognise each one in a design or a code review, prevent it, and test that your prevention works.\n\nEvery lesson asks the same six questions in the same order: what the weakness is, how it arises, what an adversary gains, how a team detects it, how to defend, and how to verify the defence.\n\nAll practice is confined to the simulations built into this course, which run a fictional device in your browser, and to hardware you own. Testing equipment you do not own, or do not have written permission to test, is illegal in most places and is not what this course teaches.`,
    },
    `## What a buffer overflow is

Suppose your firmware has a 16-byte array and some code copies 20 bytes into it. What does C do about the four bytes that don't fit? It does nothing. C doesn't check array indices, and it doesn't check the lengths you pass to \`memcpy\`, \`strcpy\`, \`sprintf\` or \`gets\`. The language standard calls an out-of-bounds access [[Undefined behaviour]], and the compiler emits no check for it.

So the copy keeps going, and whatever lives next to the array is overwritten. That is a **[[Buffer overflow]]**: a write (or a read) past the end of the memory an object owns.

You'll meet this defect under catalogue numbers in review findings, so it helps to know them. MITRE lists the classic form as CWE-120 (buffer copy without checking size of input), and the general forms as CWE-787 (out-of-bounds write) and CWE-125 (out-of-bounds read).

### Why testing doesn't find it

The defect appears wherever firmware copies bytes from outside into a fixed-size buffer: consoles, protocol parsers, file readers. Functional tests rarely find it, because inputs of the expected length behave correctly.

Here's an example. A door controller's login routine reads a PIN from a service console into a local array, compares it, and sets a flag. Every correct PIN opens the door and every wrong PIN is refused, so the routine passes its tests.

Now send a line longer than the array. The extra bytes are written past its end. If the bytes after the array hold the flag, a long enough line opens the door, although nothing in the comparison is wrong.

## How the overflow reaches something that matters

To see what an overflow can damage, you need to know what sits next to the buffer. Think back to the stack model from the architecture section.

When a function is called, the processor (or the function prologue) saves the return address and some registers, then reserves space for local variables by moving the stack pointer down. On a Cortex-M the return address is in LR on entry, and any function that calls another function pushes it to the stack.

Two facts about that layout combine badly. Arrays are filled from low addresses to high addresses, and the saved values sit at higher addresses than the locals. So an array write that runs too far walks *towards* the saved registers and the return address.`,
    {
      t: 'ascii',
      text: `higher addresses
  +---------------------+
  | return address      |  <- loaded into PC when the function returns
  | saved frame pointer |
  | authorized (1 byte) |  <- the decision the function makes
  | buf[7]              |
  |  ...                |
  | buf[0]              |  <- copy starts here and moves UP
  +---------------------+
lower addresses         (stack pointer)`,
      caption:
        'This is the frame the simulation uses. The compiler chooses the exact order of the locals, but it has no say over the direction of the copy.',
    },
    `### Why a microcontroller makes it worse

A desktop operating system puts some obstacles in the way of an overflow. A small microcontroller usually has none of them, for three reasons:

- **No memory protection by default.** Many small MCUs run everything in one privilege level with no [[MPU]] regions configured. On a desktop a stray write often ends in a segmentation fault. Here nothing stops it, and it lands in whatever RAM is there, including other tasks' stacks and driver state.
- **Predictable layout.** There is no address-space randomisation. The firmware image is the same on every unit, so an address worked out on one unit is valid on all of them.
- **Everything is close together.** Tens of kilobytes of RAM hold stacks, heap, keys and peripheral state side by side.

The stack isn't the only place this happens. The same mechanism applies to globals in \`.data\`/\`.bss\`, where the neighbour is the next global the linker placed, and to heap blocks, where the neighbour is allocator bookkeeping or another block.

## What an adversary gains

It helps to think of three levels of consequence. Each one needs more control over the overflow than the one before:

1. **Crash or reset**: any overflow that reaches saved registers. On a device that should keep running, a remotely triggerable reset is already a denial of service.
2. **Changed data**: the overflow reaches a variable that a later decision depends on (a flag, a length, a pointer, a state variable). The adversary needs no knowledge of code addresses for this.
3. **Changed control flow**: the overflow replaces the return address, so the function "returns" to a place the sender chose.

The conditions are short to state. The adversary must be able to supply the input (a UART console, a radio packet, a file on an SD card), and the copy must be longer than the buffer. You'll see all three levels in the simulation.`,
    {
      t: 'predict',
      q: 'The simulated function has `char buf[8]` followed in memory by a one-byte `authorized` flag that starts at 0. The copy has no length check. You type nine characters, the ninth being the letter `A` (0x41). The PIN you typed is wrong. What happens?',
      choices: [
        {
          t: 'The flag becomes 0x41, which is non-zero, so `if (authorized)` is taken',
          ok: true,
          why: 'The ninth byte lands on the flag. C treats any non-zero value as true, so it no longer matters that the PIN was wrong.',
        },
        {
          t: 'The processor raises a fault as soon as the ninth byte is written',
          why: 'A fault only happens if something checks the access: an MPU region, or an unmapped address. The byte after the array is ordinary, writable stack memory, so nothing objects.',
        },
        {
          t: 'Nothing: the ninth byte is dropped because the array has only eight elements',
          why: 'To drop the byte, something would have to do a bounds check, and C doesn\'t insert one. The array type only affects how the compiler computes addresses.',
        },
        {
          t: 'The return address is overwritten and the device resets',
          why: 'The return address is further up the frame. Nine bytes only get as far as the array\'s first neighbour.',
        },
      ],
      reveal:
        'The ninth byte overwrites the flag. If you keep typing, you reach the saved frame pointer and then the return address. Try it in the simulation below.',
    },
    {
      t: 'callout',
      kind: 'sim',
      md: SCOPE + ` The frame layout and the function addresses you'll see in the widget are illustrative.`,
    },
    widget(
      'stack-smash',
      { mitigation: 'none' },
      'Run 1, no mitigation. Start by making the flag non-zero with exactly one byte too many. Then write far enough to replace the return address, and note what the "device" does when the function returns.',
    ),
    widget(
      'stack-smash',
      { mitigation: 'canary' },
      'Run 2, stack canary. Repeat the same two inputs. Which of your two results is stopped, and at what moment: during the copy, or at function return?',
    ),
    widget(
      'stack-smash',
      { mitigation: 'bounds' },
      'Run 3, bounded copy. Repeat the inputs once more and compare what gets written to memory this time.',
    ),
    `### What the three runs showed

With **no mitigation**, the copy wrote every byte you typed. One extra byte changed the decision, and more bytes changed where the function returns.

In the second run you met the **canary**. It's a known value placed between the locals and the saved registers. The function epilogue (the code that runs as the function exits) compares it before returning and aborts on a mismatch. So the canary did detect the overflow, but only *after* the copy, and only at return. The corrupted memory was still corrupted.

The simulation differs from a real compiler in one detail. It puts its canary directly after \`buf\`, in front of the flag, so both of your inputs were caught. A real compiler emits one canary per protected frame, between the locals and the saved registers. With the stack protector enabled, GCC and Clang also place arrays next to it, above the scalar locals, so that a linear overflow reaches the canary before it reaches another local.

Neither of those measures helps when the array and its neighbour are fields of one struct, because the declaration fixes the order of struct fields. They don't help for globals and heap blocks either, which have no canary at all.

The **bounded copy** is the only run in which the extra bytes never reached memory. It removes the defect. The canary limits the damage of a defect you haven't found yet.

## How a team detects it

There are two ways to find an overflow before an adversary does: read the code with the right questions in mind, and run tools that look for it.

### Questions to ask in review

Ask these of every function that handles bytes from outside:

- Where does each length come from? Is it a constant, a \`sizeof\`, or a number the sender chose?
- For every write: what is the destination size, and where is it compared with the source length *before* the write?
- Is the terminator counted? A 16-byte array holds a 15-character string.
- Do loops that fill a buffer stop on the buffer size, or only on a delimiter the sender controls?

### Tools that find it

- **Compiler warnings.** Build with \`-Wall -Wextra\` and treat warnings as errors. GCC's \`-Wstringop-overflow\`, \`-Warray-bounds\` and \`-Wformat-overflow\` find cases where the sizes are visible at compile time. When the length arrives at run time, they find nothing.
- **Static analysis.** Use \`gcc -fanalyzer\`, the Clang static analyzer, or a commercial MISRA/CERT C checker. The SEI CERT C rules to know are ARR30-C (do not form out-of-range subscripts), ARR38-C (library functions must not form invalid pointers) and STR31-C (enough space for character data and the terminator).
- **Host builds with [[AddressSanitizer]].** Compile the parsing code for your PC with \`-fsanitize=address,undefined\` and run the unit tests. ASan surrounds every stack, global and heap object with poisoned "red zones", and it stops at the first out-of-bounds access and names the line. This is the highest-yield technique in this lesson. It does need the protocol code to be separable from the hardware, which the firmware engineering section showed you how to arrange.
- **Fuzzing** the same host build (for example with libFuzzer or AFL++), which generates the inputs you didn't think of.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Trusting a sanitizer to see inside a struct',
      md: `ASan checks each access against the boundaries of whole objects. Suppose \`name[16]\` and \`unlocked\` are fields of the same struct. A 17-byte copy into \`name\` stays inside the struct, so ASan reports nothing.\n\nTests for that case must assert on the neighbouring field (or on the return code). The lab at the end of this half of the section shows both kinds of test.`,
    },
    `## The defence

There are two jobs here. The first is to remove the defect. The second is to limit the damage from the defects you haven't found.

### Remove the defect: bound every copy by its destination

Pass the destination size along with the destination pointer, compare before writing, and decide explicitly what "too long" means.

For commands and credentials, the right answer to "too long" is nearly always to *reject* the input, not to truncate it. A truncated command is a different command.`,
    code(BOUNDED_COPY, 'host-tested', {
      caption:
        'A bounded copy that rejects input that is too big. It was tested on the host with lengths 0, size-2, size-1, size and size+1 under ASan.',
      explain: [
        {
          lines: '10-12',
          md: 'Invalid arguments fail closed, meaning the function refuses to act on them. A zero-size destination can\'t even hold the terminator.',
        },
        {
          lines: '13-15',
          md: 'Notice that the test is `>=` and not `>`. When `src_len == dst_size` the data would fit, but the terminator would be written one byte past the end. This off-by-one is the most common form of the defect.',
        },
        {
          lines: '16-17',
          md: 'Memory is written only now, after both checks. `memcpy` receives a length that has been proven smaller than the destination.',
        },
      ],
    }),
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Replacing `strcpy` with `strncpy` and stopping there',
      md: `\`strncpy(dst, src, sizeof dst)\` never overflows. But if the source is as long as the destination, it leaves **no terminator**, and the next \`strlen\` or \`printf("%s")\` reads past the end. It also truncates silently.\n\nIf you use it, write the terminator yourself and check for truncation. A better choice is a function such as the one above, or \`snprintf\` with its return value checked against the buffer size.`,
    },
    `### Limit the damage of the defects you haven't found

Review never finds everything, so you also want the device to fail in a controlled way when an overflow does happen. Four measures do that:

- **Stack protector.** GCC and Clang insert a canary check with \`-fstack-protector-strong\` (functions with arrays or address-taken locals) or \`-fstack-protector-all\`. On a bare-metal target you must provide two symbols yourself: \`__stack_chk_guard\` (initialise it from a random source at boot if you have one) and \`__stack_chk_fail()\`, which should log and reset. Check your toolchain's documentation for the exact symbols. The cost is a few instructions per protected function.
- **Fortified library calls.** With glibc, \`-D_FORTIFY_SOURCE=2\` together with optimisation (\`-O1\` or higher) replaces calls such as \`memcpy\`, \`strcpy\` and \`sprintf\` with checked versions. These abort when the compiler can see the size of the destination and the run-time length exceeds it. It covers only those library calls, only where the destination size is known at compile time, and only if the C library supports it, so check what your embedded C library provides before counting on it. It costs nothing to switch on in the host test build.
- **MPU.** Mark the stack and data non-executable, make flash read-only, and put a no-access guard region below each task stack, so that a stack overflow faults instead of walking into another task. The Cortex-M4 in the MAX78000 and the Cortex-M0+ in the MSPM0L2228 both include an MPU (see the platform notes in this course), but it does nothing until firmware programs it. Part A of this section covers memory protection configuration.
- **Fault handlers that fail safe.** A detected overflow should end in a controlled reset with the actuator in its safe state, not in a handler that returns.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Canary, MPU or bounds checks?',
      md: `These three answer different questions, so you aren't choosing one of them. You're choosing the order.\n\nBounds checks **prevent** the write. They are the only one of the three that keeps the device working correctly, and they cost one comparison.\n\nThe canary and the MPU **detect** a write that already happened and turn silent corruption into a reset. They're worth having because review never finds every defect. But a device that resets on demand is still a device with a vulnerability.\n\nFix the code first, then switch on the mitigations, and never count a mitigation as the fix in a review finding.`,
    },
    `## Verifying the defence

Once the fix is in, you need evidence that it works and that it stays in. Four checks give you that:

- **Boundary tests** for every buffer of size N: lengths 0, N−1 (the longest legal one), N and N+1, plus the largest length the transport can carry. Assert on the return code *and* on the neighbouring state.
- Run those tests in a host build with \`-fsanitize=address,undefined -fno-sanitize-recover=all\` in continuous integration.
- Check that the mitigation is really in the image. \`arm-none-eabi-nm firmware.elf | grep __stack_chk\` should list the guard and the fail handler, and the disassembly of a function with a local array should load and compare the guard.
- Test the fail path once on purpose in a debug build. A deliberate overflow must end in your \`__stack_chk_fail\` or MemManage handler and a clean reset.`,
    {
      t: 'exercise',
      prompt: `Review this UART line receiver. It is called from the receive interrupt for every byte. State the defect, the input that triggers it, and write a corrected version that never obeys a line that was cut short.`,
      code: C`
#define LINE_MAX 32u
static char   line[LINE_MAX];
static size_t used;

bool line_rx_put(char ch)
{
    if (ch == '\n') {
        line[used] = '\0';
        used = 0u;
        return true;                /* a complete line is ready */
    }
    line[used++] = ch;
    return false;
}`,
      hints: [
        'Look at what makes the code stop filling `line`. Who controls when that condition becomes true?',
        'Picture a sender that transmits 100 bytes and no newline. What is `used` after the 33rd byte, and where does that byte get stored?',
        'Bounding the write is only half the fix. If you drop the extra characters and then act on the first 31, is that the command the sender typed?',
      ],
      solution: `**The defect.** The only thing that stops the filling is a newline, and the sender controls that. From byte 33 onwards, each byte is written past \`line[31]\` into whatever the linker placed after it (CWE-120/CWE-787). Even exactly 32 characters followed by a newline is enough, because the terminator is then written out of bounds.

**The fix.** Stop storing at \`LINE_MAX - 1\`, remember that the line overflowed, and report the line as invalid when the newline arrives. Keeping the state in a struct also makes the function testable on the host.

\`\`\`c
${LINE_FIXED}\`\`\`

**The tests.** Send lines of 0, 30, 31, 32 and 200 characters, and an overlong line followed by a normal one (the second must be accepted). Run them under ASan. This version was compiled and run that way.`,
    },
    widget(
      'c-lab',
      {
        title: 'Fix the login copy',
        prompt: `\`check_pin\` copies the received text into an 8-byte local and compares it with the stored PIN. The second test sends a wrong PIN that is long enough to disturb the neighbouring flag. Change \`check_pin\` so that input which does not fit is **rejected** and the flag can only become 1 through the comparison. Do not change \`main\`.`,
        starter: C`
#include <stdio.h>
#include <string.h>
#include <stdint.h>

struct session {
    char    pin[8];
    uint8_t authorized;
};

static const char STORED_PIN[] = "4921";

int check_pin(const char *input)
{
    struct session s;
    s.authorized = 0;
    strcpy(s.pin, input);                 /* defect: no length check */
    if (strcmp(s.pin, STORED_PIN) == 0) {
        s.authorized = 1;
    }
    return s.authorized;
}

int main(void)
{
    char input[64];
    int n = 0, c;
    while ((c = getchar()) > 0 && c != '\n' && n < 63) {
        input[n++] = (char)c;
    }
    input[n] = '\0';
    if (check_pin(input)) {
        puts("unlocked");
    } else {
        puts("denied");
    }
    return 0;
}
`,
        solution: C`
#include <stdio.h>
#include <string.h>
#include <stdint.h>

struct session {
    char    pin[8];
    uint8_t authorized;
};

static const char STORED_PIN[] = "4921";

int check_pin(const char *input)
{
    struct session s;
    s.authorized = 0;
    if (strlen(input) >= sizeof s.pin) {  /* would not fit with its terminator */
        return 0;
    }
    strcpy(s.pin, input);
    if (strcmp(s.pin, STORED_PIN) == 0) {
        s.authorized = 1;
    }
    return s.authorized;
}

int main(void)
{
    char input[64];
    int n = 0, c;
    while ((c = getchar()) > 0 && c != '\n' && n < 63) {
        input[n++] = (char)c;
    }
    input[n] = '\0';
    if (check_pin(input)) {
        puts("unlocked");
    } else {
        puts("denied");
    }
    return 0;
}
`,
        tests: [
          { name: 'correct PIN unlocks', stdin: '4921\n', stdout: 'unlocked' },
          { name: 'wrong PIN, nine characters', stdin: '000000001\n', stdout: 'denied' },
          { name: 'wrong PIN, short', stdin: '1234\n', stdout: 'denied' },
          { name: 'wrong PIN, 40 characters', stdin: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\n', stdout: 'denied' },
          { name: 'seven characters still fit', stdin: '4921000\n', stdout: 'denied' },
        ],
        hints: [
          'The struct places `authorized` directly after `pin[8]`. Which byte of a nine-character input lands on it?',
          'Compare the length of the input with `sizeof s.pin` before copying. Remember the terminator needs a byte too.',
          'Return 0 for input that does not fit. Truncating a credential and comparing the rest is not a safe alternative.',
        ],
        explain:
          'The check happens before any byte is written, so the flag is only ever set by the comparison. On Bench-MCU, as on a real target, the unfixed version does not crash: it simply gives the wrong answer, which is why this defect survives functional testing.',
      },
      'The interpreter keeps struct fields next to each other in real simulated memory, so the defect behaves the way it would on a 32-bit MCU.',
    ),
    `## A harder case: an overflow in a global buffer

Now apply the lesson to a buffer that isn't on the stack. A sensor node receives radio packets into a 64-byte global \`rx_buf\`. The linker map shows that the next global is \`tx_power_limit\`, which caps transmit power to stay inside the radio regulations, and after it comes the function pointer \`on_packet\`. The receive routine copies \`pkt_len\` bytes, where \`pkt_len\` is the first byte of the packet.

Work through the six questions without looking back:

- What is the weakness?
- Why does the layout matter?
- What are the three levels of consequence *for this product*?
- Which tool would have found it?
- What is the fix?
- Which four packet lengths must the regression test send?

Then consider one more thing. The map file is not a secret, and neither is the firmware image (lesson 5). So "nobody knows what is after the buffer" is never a defence.`,
    {
      t: 'refs',
      items: [
        {
          title: 'CWE-120: Buffer Copy without Checking Size of Input ("Classic Buffer Overflow")',
          url: 'https://cwe.mitre.org/data/definitions/120.html',
        },
        { title: 'CWE-787: Out-of-bounds Write', url: 'https://cwe.mitre.org/data/definitions/787.html' },
        {
          title: 'SEI CERT C Coding Standard',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
          note: 'Rules ARR30-C, ARR38-C, STR31-C',
        },
        {
          title: 'GCC manual: Program Instrumentation Options',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html',
          note: '-fstack-protector-*, -fsanitize=address, -fsanitize=undefined',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A code review finds this in a packet handler. `len` is the second byte of the received packet. What is the correct finding?',
      code: C`
uint8_t name[16];
uint8_t len = pkt[1];
memcpy(name, &pkt[2], len);`,
      kind: 'code',
      choices: [
        {
          t: 'Out-of-bounds write: `len` can be up to 255 and is never compared with `sizeof name`',
          ok: true,
          why: 'The sender chooses the length, and the destination holds only 16 bytes. The check has to come before the copy.',
        },
        {
          t: 'No defect: `uint8_t` limits the length to a safe range',
          why: 'An 8-bit length still reaches 255, which is far more than the 16-byte destination. A narrow type makes the problem smaller, but the problem is still there.',
        },
        {
          t: 'The defect is that `memcpy` should be `strncpy`',
          why: 'Swapping the function doesn\'t help if the length you pass to it is still the unchecked value from the packet.',
        },
        {
          t: 'The defect is only a possible crash, so it is a reliability issue rather than a security one',
          why: 'Whatever is stored after the array gets overwritten with bytes the sender chose. That can change decisions without any crash at all.',
        },
      ],
    },
    {
      q: 'A team enables `-fstack-protector-strong` and closes the review finding "unbounded copy in `cmd_login`" as fixed. Why is that wrong?',
      kind: 'security',
      choices: [
        {
          t: 'The canary only detects some overflows, at function return; the unbounded copy is still there',
          ok: true,
          why: 'The canary sits beyond the locals, so a neighbouring local can be corrupted and used before the check ever runs. And when the check does catch an overflow, the result is still a reset that someone triggered remotely. A canary detects one consequence. The defect and its other consequences are still there.',
        },
        {
          t: 'Stack protectors rely on an operating system, so they do nothing on a bare-metal Cortex-M product',
          why: 'Stack protectors are a compiler feature. They work on any target, as long as the firmware supplies the guard variable and the fail handler.',
        },
        {
          t: 'The canary value is secret, and secrets cannot be stored on a microcontroller',
          why: 'A guard value does have to be hard to guess, but that\'s a provisioning detail. It isn\'t the reason the finding stays open.',
        },
        {
          t: 'Canaries slow every protected function so much that the watchdog will fire',
          why: 'The cost is one load and one compare per protected function. Next to the time one UART byte takes, that is negligible.',
        },
      ],
    },
    {
      q: 'Your host test copies 17 bytes into `ctx.name[16]`, which is followed in the same struct by `ctx.unlocked`. The test runs under AddressSanitizer and ASan reports nothing. What should you conclude?',
      kind: 'concept',
      choices: [
        {
          t: 'ASan cannot see an overflow that stays inside one struct; assert on `ctx.unlocked`',
          ok: true,
          why: 'ASan checks the boundaries of whole objects. Its red zones go around objects, and there are none between the fields of a struct. So the test needs an assertion on the neighbouring field or on the return code. Functional assertions like that are what cover the case of an overflow inside one object.',
        },
        {
          t: 'The code is safe, because ASan detects every out-of-bounds write made by a host test',
          why: 'ASan detects accesses that leave an object. As far as its shadow memory is concerned, two fields of one struct are the same object.',
        },
        {
          t: 'ASan does not check `memcpy`, only direct array indexing',
          why: 'ASan does intercept `memcpy` and checks both ranges. The limitation here comes from where the red zones are. Which function did the write makes no difference.',
        },
        {
          t: 'The test must be run on the target, where the struct is laid out differently',
          why: 'The overflow is a property of the C code, and you can reproduce it on the host. What\'s missing is a check that can see it.',
        },
      ],
    },
    {
      q: 'Which statement about `strncpy(dst, src, sizeof dst)` is correct?',
      kind: 'code',
      choices: [
        {
          t: 'It never writes past `dst`, but can leave `dst` without a terminator',
          ok: true,
          why: 'This happens when `src` has `sizeof dst` or more characters. The next string operation on `dst` then reads past its end, so the defect has moved from a write to a read.',
        },
        {
          t: 'It always terminates `dst`, by overwriting the last byte if necessary',
          why: 'It pads with zeros only when the source is shorter than the count. When the source is full length, every byte is used for data.',
        },
        {
          t: 'It returns the number of characters that did not fit, so truncation is easy to detect',
          why: 'It returns the destination pointer. So nothing tells you about truncation unless you test for it yourself.',
        },
        {
          t: 'It is unsafe because it can write more than `sizeof dst` bytes',
          why: 'It writes exactly the count you give it. Its problems are the missing terminator and the silent truncation.',
        },
      ],
    },
    {
      q: 'A bare-metal product has no MPU regions configured. Which consequence of a stack buffer overflow does this make *more* likely than on a system with memory protection?',
      kind: 'arch',
      choices: [
        {
          t: "The stray write silently corrupts unrelated state, such as another task's stack",
          ok: true,
          why: 'Nothing faults on the write. With no access permissions set up, every RAM address is writable from every context, so the error isn\'t contained.',
        },
        {
          t: 'The compiler refuses to build functions that contain arrays unless an MPU is configured',
          why: 'The compiler has no way of knowing whether an MPU will be configured at run time.',
        },
        {
          t: 'The overflow is detected by the watchdog, which takes over the job of the missing MPU',
          why: 'A watchdog detects code that stops feeding it. If the data is corrupted but the main loop is healthy, the loop keeps feeding it.',
        },
        {
          t: 'The overflow cannot reach the return address, which only an MPU region makes writable',
          why: 'The frame layout is the same with or without an MPU. A protection unit polices whole regions and knows nothing about individual stack slots.',
        },
      ],
    },
    {
      q: 'You must choose the regression test for a fixed 32-byte line buffer. Which set of line lengths gives the most evidence for the least effort?',
      kind: 'security',
      choices: [
        {
          t: '0, 31, 32, 33 and the transport maximum, run under ASan',
          ok: true,
          why: 'Defects cluster at the boundary: the longest legal value, the first illegal one, and the off-by-one between them. Assert on the result and on the adjacent state as well.',
        },
        {
          t: '5, 10, 15 and 20, because they are typical command lengths',
          why: 'Typical inputs exercise the path that already worked before the fix. None of them comes anywhere near the limit.',
        },
        {
          t: 'One line of 10,000 characters',
          why: 'A huge input shows that a gross overflow is handled, but it tells you nothing about the off-by-one at the exact boundary.',
        },
        {
          t: '31 only, since it is the longest legal line',
          why: 'The longest legal case shows that the fix didn\'t break valid input. It doesn\'t show that invalid input is refused.',
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { BOUNDED_COPY, LINE_FIXED };
