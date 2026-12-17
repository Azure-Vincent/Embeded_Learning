import { C, code } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const NS_RANGE = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

/* The non-secure RAM window of this (fictional) memory map. On a real Armv8-M
 * part, ask the hardware instead: see the CMSE fragment later in the lesson. */
#define NS_RAM_BASE 0x20040000u
#define NS_RAM_END  0x20080000u            /* first address past the window */

#define SIGN_MAX_MSG 256u
#define SIG_LEN      64u

/* True only if [addr, addr+len) lies wholly inside the non-secure window. */
bool ns_range_ok(uint32_t addr, uint32_t len)
{
    if (len == 0u) {
        return false;                          /* nothing to do: reject, do not guess */
    }
    if (addr < NS_RAM_BASE || addr >= NS_RAM_END) {
        return false;
    }
    return len <= (NS_RAM_END - addr);         /* no addr + len: it cannot wrap */
}

typedef enum { SVC_OK = 0, SVC_BAD_ARG = -1, SVC_DENIED = -2 } svc_status_t;

/* Provided by the secure side. */
const uint8_t *mem_from_addr(uint32_t addr);   /* address -> pointer (identity on target) */
uint8_t *mem_from_addr_rw(uint32_t addr);
bool key_slot_is_signing_key(uint32_t slot);
void ecdsa_sign_with_slot(uint32_t slot, const uint8_t *msg, uint32_t len, uint8_t sig[SIG_LEN]);

/* Secure service: sign a non-secure caller's message with a key the caller never sees. */
svc_status_t svc_sign(uint32_t slot, uint32_t msg_addr, uint32_t msg_len,
                      uint32_t sig_addr, uint32_t sig_cap)
{
    uint8_t msg[SIGN_MAX_MSG];                 /* secure-side copies */
    uint8_t sig[SIG_LEN];

    if (msg_len == 0u || msg_len > SIGN_MAX_MSG || sig_cap < SIG_LEN) {
        return SVC_BAD_ARG;
    }
    if (!ns_range_ok(msg_addr, msg_len) || !ns_range_ok(sig_addr, SIG_LEN)) {
        return SVC_BAD_ARG;
    }
    if (!key_slot_is_signing_key(slot)) {
        return SVC_DENIED;
    }

    memcpy(msg, mem_from_addr(msg_addr), msg_len);     /* fetch once */
    ecdsa_sign_with_slot(slot, msg, msg_len, sig);     /* work only on the copy */
    memcpy(mem_from_addr_rw(sig_addr), sig, SIG_LEN);  /* write only the result */

    memset(msg, 0, sizeof msg);                /* see the Key management lesson on clearing */
    memset(sig, 0, sizeof sig);
    return SVC_OK;
}
`;

const CMSE_ENTRY = C`
#include <arm_cmse.h>            /* secure image is built with -mcmse */
#include <stdint.h>

typedef struct { uint32_t slot; const uint8_t *msg; uint32_t msg_len; uint8_t *sig; uint32_t sig_cap; } sign_req_t;

int32_t __attribute__((cmse_nonsecure_entry)) sign_entry(const sign_req_t *ns_req)
{
    sign_req_t req;

    /* 1. The request structure itself must be non-secure memory the caller may read. */
    if (cmse_check_address_range((void *)ns_req, sizeof *ns_req,
                                 CMSE_NONSECURE | CMSE_MPU_READ) == NULL) {
        return SVC_BAD_ARG;
    }
    req = *ns_req;                               /* 2. copy once; never read ns_req again */

    /* 3. Each buffer the request names gets the same question. */
    if (req.msg_len == 0u || req.msg_len > SIGN_MAX_MSG || req.sig_cap < SIG_LEN) {
        return SVC_BAD_ARG;
    }
    if (cmse_check_address_range((void *)req.msg, req.msg_len,
                                 CMSE_NONSECURE | CMSE_MPU_READ) == NULL ||
        cmse_check_address_range(req.sig, SIG_LEN,
                                 CMSE_NONSECURE | CMSE_MPU_READWRITE) == NULL) {
        return SVC_BAD_ARG;
    }
    return sign_checked(&req);                   /* 4. copy in, sign, copy out, as before */
}
`;

const FLAWED = C`
static uint8_t  key_store[4][32];        /* secure RAM */
static uint32_t stats[8];                /* secure RAM: per-service call counters */

/* Non-secure callable: derive a session key from key_store[slot] into out. */
int32_t __attribute__((cmse_nonsecure_entry))
derive_entry(uint32_t slot, const uint8_t *salt, uint32_t *salt_len, uint8_t *out)
{
    uint8_t tmp[64];

    stats[slot]++;
    if (*salt_len > sizeof tmp) {
        return -1;
    }
    memcpy(tmp, salt, *salt_len);
    kdf(key_store[slot], tmp, *salt_len, out);      /* writes 32 bytes to out */
    return 0;
}`;

export default {
  id: 'def-a-tee',
  title: 'Trusted execution environments and hardware isolation',
  minutes: 66,
  summary:
    'Two worlds on one processor. You learn how TrustZone for Armv8-M, TrustZone with a trusted OS on Cortex-A, and RISC-V PMP each separate a small trusted side from everything else, and why the interface between the worlds becomes the place attacks go.',
  skills: ['def-a-tee-partition', 'def-a-secure-api-review', 'def-a-ns-pointer-check'],
  blocks: [
    `## Why a device needs isolation the kernel cannot override

Start with how much code an ordinary connected device runs. A connected sensor, for example, has an RTOS, a TCP/IP stack, a TLS library, a JSON parser, a file system and an over-the-air update client. That's several hundred thousand lines of C, most of it written by other people.

With that much code, you have to assume it contains a defect of the kind covered in the Buffer overflows lesson. Now look at what else is on the same device: a private key that identifies it to the cloud, and the code that verifies firmware updates. If nothing separates them from the rest, one defect in the stack exposes both.

Hardware isolation is the answer to that. It places a small amount of trusted code and its keys behind a boundary that the rest of the firmware can't cross, so that they keep working correctly after the main software stack has been compromised. You'll find it on microcontrollers and application processors that hold long-term keys or verify their own updates.

You already know two other answers, so let's see why they aren't enough here.

The previous lesson's answer was to move the key into a secure element. That doesn't fit when the bill of materials has no room for one. It also doesn't fit when the product needs more than key storage, and needs *code* (update verification, attestation, a usage policy) to keep running correctly after the network stack has been taken over.

The Debug port and memory protection lesson introduced privilege separation with an MPU, where tasks run unprivileged and the kernel runs privileged. That helps up to a limit. The kernel, every driver and every interrupt handler all run privileged, and a bug in any of them owns the whole chip.

So the requirement is a boundary that the *entire* ordinary software stack sits outside, kernel included.

## Two worlds on one processor

A **[[Trusted execution environment]]** (TEE) is an execution context that the hardware isolates from the main software stack. Code and data inside it keep their confidentiality and integrity even when the main stack is compromised. The usual way to picture it is as two worlds on one processor:

- the **normal world** (also called the *non-secure* or *rich* side) runs the RTOS or operating system, the drivers, the protocol stacks and the application;
- the **secure world** runs a small amount of code that holds keys and enforces policy.

The hardware gives the secure world three things:

1. Memory and peripherals that the normal world can't access, whatever privilege level the normal-world code runs at.
2. A limited set of entry points. The normal world can request a service, but it can't jump into the middle of secure code.
3. A guarantee that the secure world starts first after reset. That lets it configure the boundary before any normal-world instruction executes.

How does this compare with the secure element from the previous lesson? A TEE has no bus to probe, and it can run code you write. On the other hand, it shares a die, a clock, a power rail and caches with the software it distrusts. So its resistance to the physical attacks of Embedded Security is only that of the host chip. A TEE gives you isolation against **software** adversaries. Treat physical resistance as a separate question.

## TrustZone for Armv8-M

We'll look at one implementation in detail, and then at how two other architectures do the same job. The detailed one is the Security Extension, an optional part of the Armv8-M architecture. It's present on cores such as Cortex-M23 and Cortex-M33, and on later Armv8-M and Armv8.1-M cores.

Whether a given microcontroller includes it, and how its memory and peripherals are divided, is a property of the chip. For everything below, the Arm documents in the references are the authority, and for the vendor-specific parts it's the chip's reference manual.

### Two security states

The processor is always in one of two states: **Secure** or **Non-secure**.

This is a second axis. It's independent of the Thread/Handler modes and the privileged/unprivileged levels you know from Armv7-M. Each world has its own privileged and unprivileged code, its own MPU, its own stack pointers and its own vector table. So a non-secure RTOS runs as it always did, with its kernel privileged, and it still can't touch secure memory.

You might expect the state to be selected by writing a control bit. It isn't. The state follows from **where the executing code lives**: code in secure memory runs in the Secure state, and code in non-secure memory runs in the Non-secure state.

### Attribution: which addresses belong to which world

If the state depends on where code lives, something has to say which addresses are which. Every address has a security attribute, and there are three of them:

| Attribute | Who can access it | Used for |
|---|---|---|
| **Secure** | Secure state only | Secure code, data, stacks, keys, secure peripherals |
| **Non-secure callable (NSC)** | Secure memory with one extra property: it may contain valid entry points for calls from the Non-secure state | A small region holding only entry veneers |
| **Non-secure** | Both states | The RTOS, the application, their RAM and peripherals |

Two units decide the attribute of an address:

- The **IDAU** (implementation defined attribution unit) is fixed logic supplied by the chip designer. It gives the chip a default map.
- The **[[SAU]]** (security attribution unit) is programmable. Secure firmware uses it to define a small number of regions early in boot. How many regions it has is a chip parameter.

The processor combines the two results and uses the **more secure** one.

Now follow what happens at reset. Before the SAU is enabled, the address space is treated as Secure, and the processor starts in the Secure state. So secure boot code runs first. It programs the SAU, assigns peripherals and interrupts to a world, and only then starts the non-secure image. Peripheral assignment is done by vendor-specific logic that sits alongside the SAU, and its name and registers differ on every chip family.

What if non-secure code tries to access a Secure address anyway? It gets no data back. The access raises a fault, and that fault is handled in the Secure state.`,
    {
      t: 'ascii',
      text: String.raw`
   Non-secure world                      |  Secure world
                                         |
   application tasks   (unprivileged)    |  secure services: crypto, storage,
   RTOS kernel, drivers (privileged)     |  attestation, update verification
   TCP/IP, TLS, parsers, OTA client      |  secure boot code (runs first)
                                         |
        call  ---------------------------+-->  [ NSC region: SG veneers only ]
              <--------------------------+---  return, registers cleared
                                         |
   non-secure flash, RAM, peripherals    |  secure flash, RAM, key storage,
   non-secure interrupts                 |  TRNG, secure interrupts
                                         |
   -------------------------- one processor, one die -----------------------
`,
      caption:
        'Address attribution draws the boundary. From the left-hand side, the only way in is a call that lands on a secure gateway in the non-secure callable region.',
    },
    {
      t: 'check',
      questions: [
        {
          q: 'For one address, the IDAU reports Non-secure, and the SAU region that covers it is marked Secure. Code running in the Non-secure state reads that address. What happens?',
          kind: 'arch',
          choices: [
            {
              t: 'The access faults: the address counts as Secure',
              ok: true,
              why: `The processor combines the two attributions and uses the more secure one. The address is Secure, so a non-secure access raises a fault that is handled in the Secure state.`,
            },
            {
              t: 'It succeeds, as the fixed IDAU outranks the SAU',
              why: `Neither unit outranks the other. The rule is that the more secure of the two results wins, whichever unit produced it.`,
            },
            {
              t: 'It returns zeros, so the caller learns nothing',
              why: `The lesson describes no silent read. A non-secure access to a Secure address gets no data back because it faults.`,
            },
            {
              t: 'It succeeds until the non-secure side enables the SAU',
              why: `Only secure code can configure the SAU, and it does so at boot before any non-secure code runs. The non-secure side has no say in it.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: bringing up the boundary',
      md: `Secure boot code programs the attribution and assigns peripherals and interrupts before the non-secure image runs. If that configuration is wrong, the non-secure image faults at its first access to something it no longer owns, and the board looks dead. Bring the partition up on a development board while debug is still open and the lifecycle is still in a development state, so that a probe can reflash both images. Keep a known-good pair of secure and non-secure images, change one region or one peripheral assignment at a time, and close debug only after the boundary has passed its tests.`,
    },
    `### Entering and leaving the secure world

The normal world needs to ask the secure world for services, so there has to be a way across. A function call from non-secure code into secure code is an ordinary branch with one condition that the hardware enforces. The first instruction executed at the destination must be a **secure gateway** instruction (\`SG\`), and it must be located in memory attributed as non-secure callable ([[Non-secure callable region]]).

A branch from the Non-secure state to any other secure address faults. That one rule is what turns "the secure world" into a fixed list of entry points.

In practice you don't write \`SG\` by hand. With GCC or Arm Compiler, you mark a function with the \`cmse_nonsecure_entry\` attribute and build the secure image with \`-mcmse\`. (CMSE is Arm's name for the toolchain support for the extension.) The tools then do three things for you:

- The linker places a short *veneer* for each entry function in the NSC region. A veneer consists of the gateway instruction and a branch to the real function in secure memory.
- The linker also produces an import library of veneer addresses, which the non-secure project links against.
- The compiler generates a special return sequence. It clears the registers that hold secure values, and returns with a branch instruction that switches back to the Non-secure state.

Calls can go the other way too, when secure code invokes a non-secure callback. Those use a function-pointer type marked \`cmse_nonsecure_call\`. The compiler saves and clears secure register contents before the branch, and the hardware arranges for the return to re-enter the Secure state.

What about interrupts? Each one is assigned to one world. Suppose a non-secure interrupt arrives while secure code is running. The processor itself saves the secure register state on the secure stack and clears the registers before the non-secure handler starts. So the handler can't read what the secure code was working on.

For the exact instruction encodings, the special return values and the stacking rules, read the Armv8-M Architecture Reference Manual. This course does not reproduce them.

### What an application engineer handles

Most teams don't write the secure world from nothing. Trusted Firmware-M (TF-M) is an open-source reference implementation of the secure side for Armv8-M. It provides secure boot, and then a set of services (cryptography, protected storage, attestation, firmware update) behind the PSA Certified functional APIs.

Your non-secure application calls \`psa_\` functions, and the library crosses the boundary for it. Vendor SDKs package TF-M or an equivalent.

That leaves you with two decisions: *what goes on which side*, and *how the boundary is reviewed*. The rest of the lesson covers both.

## The same idea on other architectures

### TrustZone on Cortex-A

Application processors use the same name, TrustZone, for a design whose mechanism is different. Armv8-A has exception levels that run from EL0 (applications) to EL3. To switch between worlds, execution passes through a **secure monitor** at EL3, which is entered by a dedicated instruction (the secure monitor call, \`SMC\`).

The normal world runs Linux at EL1, with its applications at EL0. The secure world runs a **trusted OS** at secure EL1, which hosts *trusted applications* at secure EL0. OP-TEE is a widely used open-source trusted OS. Trusted Firmware-A is the reference implementation of the boot stages and the monitor.

Here are the two designs side by side.

| | Armv8-M | Armv8-A |
|---|---|---|
| World switch | A function call through a gateway; fast | A trap to monitor firmware, which saves and restores context |
| Secure-side software | Bare-metal services or a small partition manager | A trusted OS with its own scheduler, memory management and applications |
| Memory division | SAU/IDAU attribution by address | Bus-level secure/non-secure attribute, address-space controllers and the MMU |
| Typical use | Keys, crypto, attestation and update on a microcontroller | DRM, payment, key stores, firmware TPM on a Linux or Android device |

The mechanisms differ, but the reasoning carries over. What belongs inside, and why the interface is the attack surface, are the same questions on both.

### RISC-V: privilege modes and PMP

RISC-V has no built-in pair of worlds. What it has is privilege modes: machine mode (**M-mode**, the highest), an optional supervisor mode, and user mode (**U-mode**). A small RISC-V microcontroller typically implements M and U.

The protection mechanism is **[[PMP]]** (physical memory protection). It's a set of entries, configured through control and status registers that only M-mode can write. Each entry grants read, write and execute permission over an address range to the lower-privilege modes.

Two properties of PMP matter for building a TEE:

- By default, PMP constrains U-mode (and S-mode) and leaves M-mode alone. But an entry can be **locked**. A locked entry applies to M-mode as well, and it can't be changed until reset. Boot code uses this to make its own code read-only, or to make a key region inaccessible, for the rest of the session.
- U-mode enters M-mode only by a trap (\`ecall\`, an interrupt or an exception), and it lands at the handler address M-mode configured.

On a chip like this, you build a TEE by convention. A small M-mode monitor is the secure world. Everything else, including the RTOS kernel, is pushed down to U-mode behind PMP. That takes more porting work than on Armv8-M, where the non-secure RTOS stays privileged in its own world.

Later extensions to the PMP rules exist, and so do vendor-specific world-style mechanisms. Check the RISC-V privileged specification and your chip's manual to see what is implemented. The ESP32 family in this course includes both Xtensa and RISC-V parts, and the isolation features differ between them.

## What belongs on the secure side`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: put in only what must survive a normal-world compromise',
      md: `For each piece of code or data you're thinking of putting inside, ask one question: *if an attacker has full control of the normal world, including its kernel, what must still hold?* The two tables show how that question sorts a typical device.

| Inside | Why |
|---|---|
| Long-term keys and the operations that use them (sign, decrypt, derive) | The key is used by request and never appears in normal-world memory |
| Random number generation used for keys | A normal world that can influence randomness can weaken every key |
| Attestation: measuring the non-secure image and signing the report | A report produced by the code being reported on proves nothing |
| Update verification and the anti-rollback counter | Otherwise a compromised stack installs its own image and persists |
| Protected storage for small secrets and counters | Integrity and confidentiality against the non-secure file system |
| Lifecycle and debug-authentication decisions | Reopening debug must not be a normal-world decision |

| Outside | Why |
|---|---|
| Network stacks, TLS record handling, parsers, file systems | Large, exposed to hostile input, updated often |
| The RTOS and device drivers | They do not need the keys; they need the *results* of key operations |
| Application logic | Changes every release |

**Why small matters.** Everything in the secure world can reach every key. That makes the secure world the system's **trusted computing base**: the code the whole system's security depends on. Three things follow from that. Its defect count scales with its size. A defect there is a total compromise. And it's the hardest part to update, because it's the part that verifies updates.

A secure side of a few thousand reviewed lines with a handful of entry points can be audited. A secure side that has grown a TLS stack "for convenience" has recreated the problem it was meant to solve.

(TF-M can further separate secure services from each other. If your secure side has more than one tenant, consult its documentation on isolation levels.)`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Secure code is part-way through a signing operation, with intermediate values in registers, when a non-secure interrupt arrives. What can the non-secure handler read from those registers?',
          kind: 'arch',
          choices: [
            {
              t: 'Nothing secure: they were saved and cleared first',
              ok: true,
              why: `When a non-secure interrupt pre-empts secure code, the processor itself saves the secure register state on the secure stack and clears the registers before the handler starts.`,
            },
            {
              t: 'The values, as interrupts run in the caller world',
              why: `The handler does run in the Non-secure state, which is exactly why the processor clears the secure values before it starts.`,
            },
            {
              t: 'Only what the compiler left in callee-saved ones',
              why: `The compiler's clearing applies when an entry function returns. On pre-emption by an interrupt, the hardware does the saving and clearing, and it doesn't depend on what the compiler chose.`,
            },
            {
              t: 'The values, since both worlds share one stack',
              why: `Each world has its own stack pointers, and the secure state is saved on the secure stack.`,
            },
          ],
        },
        {
          q: 'A non-secure diagnostic app asks a secure service to reopen debug, and passes a flag saying that the technician has already authenticated. What should the service do?',
          kind: 'security',
          choices: [
            {
              t: 'Check the credential itself, inside',
              ok: true,
              why: `Reopening debug is a decision that must survive a normal-world compromise, so it is made on the secure side. A flag from the normal world is an input that a compromised stack can set to anything.`,
            },
            {
              t: 'Trust it, as only privileged code can call it',
              why: `Privileged non-secure code is exactly what the design assumes may be compromised. Privilege in the normal world carries no weight on the secure side.`,
            },
            {
              t: 'Trust it, as the call came through a gateway',
              why: `A gateway fixes where a call may enter. It says nothing about whether the arguments it carries are true.`,
            },
            {
              t: 'Refuse it always: debug can never be reopened',
              why: `A lifecycle can allow a returned state with debug reopened once the secrets are gone. The point is where the decision is made, not that it is forbidden.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: updating the secure side',
      md: `The secure side verifies updates, so a defect in a new secure image can leave a device unable to verify the next one, and then no update can repair it. Before any secure-side change leaves your desk, test on a development unit that the new image installs, and that it then accepts and installs a further signed update. Keep the previous secure image available as a known-good fallback, change one service at a time, and roll the release out to a small group of units before the rest.`,
    },
    `## The secure API is the attack surface

The hardware makes it impossible for the normal world to read secure memory directly. But the hardware does nothing about a secure function that reads or writes secure memory **on the normal world's behalf**.

Think about what an entry function is. It receives arguments chosen by a caller who may be hostile, and it runs with full secure privileges. If it trusts those arguments, the caller is steering privileged code. This is the **[[Confused deputy]]** problem: a privileged component is tricked into misusing its authority for a less-privileged requester.

Let's make that concrete with a service that signs a message. The caller passes a pointer to the message, its length, and a pointer to where the signature should go.`,
    {
      t: 'predict',
      q: "The non-secure caller passes, as the *output* pointer, the address of the secure world's own table of key-usage permissions. The secure function does not check where the pointer points. What happens?",
      choices: [
        {
          t: 'The secure function overwrites its own permission table with signature bytes',
          ok: true,
          why: `Secure code is allowed to write to secure memory, so the hardware sees a legal access. The caller has chosen where privileged code writes, and that gives them a write primitive into the trusted side.`,
        },
        {
          t: 'The processor faults, because a non-secure pointer value cannot name a secure address',
          why: `A pointer is only a number. Attribution is checked when an access happens, against the state of the code performing it. So ask yourself which code performs this access.`,
        },
        {
          t: 'The write is silently redirected to non-secure memory, because the request came from that world',
          why: `The hardware keeps no record of which world supplied a pointer value. Only the secure function can decide whether to honour it or reject it.`,
        },
        {
          t: 'Nothing: the SAU blocks any write whose address originated in the non-secure world',
          why: `The SAU attributes addresses to worlds. It doesn't track where the data in a register came from.`,
        },
      ],
      reveal: `The isolation hardware enforces the boundary against *direct* access. Indirect access through a service is the service's responsibility.

The same flaw works in the other direction. With an unchecked *input* pointer, the function becomes a read primitive. A request that says "sign the 32 bytes at this address", pointed at key storage, leaks information about the key.`,
    },
    `### The checks every entry function needs

So the entry function has to do the checking that the hardware can't. There are seven checks, and every entry function needs all of them.

1. **Every pointer and its whole length must lie in non-secure memory** that the caller itself could access. Checking only the first byte isn't enough, because a range can start in non-secure RAM and run on into secure RAM.
2. **Range arithmetic must not wrap.** In 32 bits, \`addr + len\` overflows for large \`len\`, exactly as in the Integer overflows lesson.
3. **Fetch once.** Non-secure memory can change between your check and your use. A non-secure interrupt can pre-empt secure code, and on multi-core parts another core may be running. If you read a length, validate it, and then read it again, that's a **[[Double fetch]]**, and the second read may differ from the first. So copy the arguments into secure memory, validate the copy, and use only the copy.
4. **Validate every index, handle and enum** against the secure side's own tables. A key slot number is as much an attacker-controlled value as a pointer is.
5. **Enforce policy per key.** Whether this slot may sign, and for whom, is decided inside.
6. **Return only what was asked for.** Clear temporary buffers. Return a status code. Never return a pointer into secure memory, and never return an error detail that varies with secret data.
7. **Expect re-entry.** The normal world can call an entry function again while an earlier call is suspended by a non-secure interrupt. An entry function must either be safe when that happens or refuse it with a lock.

Before you read the code, try the arithmetic in point 2 for yourself.`,
    {
      t: 'exercise',
      prompt: `A secure function checks a caller's buffer with \`if (addr + len <= NS_RAM_END)\`, where all values are \`uint32_t\` and \`NS_RAM_END\` is \`0x20080000\`. The caller passes \`addr = 0xFFFFFFF0\` and \`len = 0x20\`. What value does \`addr + len\` evaluate to? Give it in decimal.`,
      hints: [
        'Unsigned 32-bit addition is performed modulo 2^32, so a sum that goes past the top starts again from 0.',
        '0xFFFFFFF0 is 16 below 2^32. You are adding 0x20, which is 32. By how much does that pass the top?',
      ],
      answer: { type: 'number', value: 16, tol: 0 },
      solution: `**16** (\`0x00000010\`). The address is 16 below 2^32 and you add 32, so the sum passes the top by 16 and wraps round to 16.

Now look at what the check does with that. 16 is far below \`NS_RAM_END\`, so the check passes. It has approved a buffer that starts at the very top of the address space, nowhere near non-secure RAM.

Two repairs are needed. Check the *start* against the window as well. And compare \`len\` with the space remaining (\`len <= NS_RAM_END - addr\`), so that there's no addition left to wrap. The function below does both.`,
    },
    code(NS_RANGE, 'host-tested', {
      caption:
        'This is the validation logic. It was compiled with gcc -Wall -Wextra -std=c11 and tested on the host with a stand-in memory map. The tests covered ranges at both edges, wrapping lengths, secure addresses for input and output, and a bad slot. It demonstrates the checks. It is not a TrustZone build.',
      explain: [
        {
          lines: '15-24',
          md: 'These are the two repairs from the exercise. The start must be inside the window, and the length is compared with the bytes remaining after `addr`. You might worry that `NS_RAM_END - addr` could underflow. It cannot, because the previous test has already established `addr < NS_RAM_END`.',
        },
        {
          lines: '41-43',
          md: "Before any memory is touched, the sizes are bounded against the secure side's own limits. The caller states how much room it has for the signature. If that is too little, the function returns an error. It does not write a truncated signature.",
        },
        {
          lines: '44-46',
          md: 'Both buffers are checked over their full length. Notice which length the output check uses. It is `SIG_LEN`, the amount that will actually be written, and not the capacity the caller claimed.',
        },
        {
          lines: '47-49',
          md: 'This is the policy check. The slot number is looked up in a secure table, and a slot that is out of range or has the wrong purpose is refused.',
        },
        {
          lines: '51-53',
          md: `This is "fetch once". The message is copied into secure RAM one time, and the signature is computed over the copy. If the caller changes its buffer after this line, it makes no difference to the secure side.`,
        },
        {
          lines: '55-56',
          md: `The temporaries are cleared before the function returns. On a target, use a clearing function that the compiler can't remove, as the Key management lesson discussed.`,
        },
      ],
    }),
    {
      t: 'figure',
      caption:
        "The two tests in ns_range_ok, using this lesson's fictional window. A range is accepted only if it starts inside the window and its length fits in the bytes left before the end. Not to scale: what lies outside the window depends on the memory map, and the check treats all of it as off limits.",
      svg: `<svg viewBox="0 0 680 236" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="Non-secure window from 0x20040000 to 0x20080000 with one accepted and two rejected ranges"><text x="40" y="28" fill="currentColor">bytes left after addr = NS_RAM_END − addr</text><rect x="40" y="44" width="160" height="40" fill="var(--surface)" stroke="currentColor"/><rect x="200" y="44" width="280" height="40" fill="var(--ok-soft)" stroke="var(--ok)"/><rect x="480" y="44" width="160" height="40" fill="var(--surface)" stroke="currentColor"/><text x="120" y="69" text-anchor="middle" fill="var(--muted)">outside</text><text x="340" y="69" text-anchor="middle" fill="currentColor">non-secure window</text><text x="560" y="69" text-anchor="middle" fill="var(--muted)">outside</text><text x="200" y="106" text-anchor="middle" font-size="13" fill="currentColor">0x20040000</text><text x="480" y="106" text-anchor="middle" font-size="13" fill="currentColor">0x20080000</text><rect x="380" y="128" width="90" height="16" fill="var(--ok-soft)" stroke="var(--ok)"/><text x="40" y="141" fill="currentColor">A accepted</text><text x="490" y="141" font-size="13" fill="var(--muted)">len ≤ bytes left</text><rect x="440" y="164" width="100" height="16" fill="var(--bad-soft)" stroke="var(--bad)"/><text x="40" y="177" fill="currentColor">B rejected</text><text x="550" y="177" font-size="13" fill="var(--muted)">len &gt; bytes left</text><rect x="612" y="200" width="28" height="16" fill="var(--bad-soft)" stroke="var(--bad)"/><text x="40" y="213" fill="currentColor">C rejected</text><text x="600" y="213" text-anchor="end" font-size="13" fill="var(--muted)">starts at 0xFFFFFFF0, outside</text></svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Using the window in the listing (`NS_RAM_BASE` 0x20040000, `NS_RAM_END` 0x20080000), what does `ns_range_ok(0x2007FFF0, 0x20)` return?',
          kind: 'code',
          choices: [
            {
              t: 'false: only 16 bytes are left in the window',
              ok: true,
              why: `The start is inside the window, so the function reaches the last test: 0x20080000 − 0x2007FFF0 = 0x10, which is 16 bytes. The length 0x20 is 32 bytes, so the range would run 16 bytes past the end.`,
            },
            {
              t: 'true: the start address lies inside the window',
              why: `A valid start is only the first test. A range can begin inside the window and run on into memory beyond it, which is why the length is compared with the bytes left.`,
            },
            {
              t: 'true: addr + len does not wrap in 32 bits here',
              why: `The function never computes addr + len, and not wrapping isn't the condition it tests. A range that doesn't wrap can still cross the end of the window.`,
            },
            {
              t: 'false: the length 0x20 exceeds SIGN_MAX_MSG',
              why: `\`ns_range_ok\` knows nothing about \`SIGN_MAX_MSG\`, and 32 is well below 256 anyway. The rejection comes from the window.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Checking an 8-byte output buffer at the edges of the window',
      problem: `A secure service \`svc_read_counter(out_addr)\` writes an 8-byte counter value into a buffer that the non-secure caller names. It validates the buffer with \`ns_range_ok\` from the listing, with the window from 0x20040000 to 0x20080000. Three calls arrive with \`out_addr\` = 0x2007FFF8, 0x2007FFFC and 0x2003FFFC. Decide which are accepted, and which host tests you write before the service runs on a board.`,
      steps: [
        {
          ask: 'Which length do you pass to the check?',
          md: `8, the number of bytes the service will actually write. As with \`SIG_LEN\` in the listing, you check what you will write, not a capacity the caller claims.`,
        },
        {
          ask: 'Is 0x2007FFF8 accepted?',
          md: `It is at or above 0x20040000 and below 0x20080000, so the start test passes. Bytes left: 0x20080000 − 0x2007FFF8 = 0x8 = 8. The length 8 ≤ 8, so the call is **accepted**. It writes the last 8 bytes of the window, 0x2007FFF8 to 0x2007FFFF.`,
        },
        {
          ask: 'And 0x2007FFFC?',
          md: `The start is inside. Bytes left: 0x20080000 − 0x2007FFFC = 0x4 = 4. The length 8 > 4, so it is **rejected**. Accepting it would write 4 bytes past the end, at 0x20080000 to 0x20080003.`,
        },
        {
          ask: 'And 0x2003FFFC?',
          md: `It is below 0x20040000, so the start test fails and the call is **rejected**, even though 4 of its 8 bytes (0x20040000 to 0x20040003) would land inside the window. A range that starts outside is refused whole.`,
        },
        {
          ask: 'Which cases go into the host test suite?',
          md: `These three, plus the other edges: 0x20040000 (first byte of the window, accepted), 0x20080000 (the end itself, rejected), a length of 0 (rejected) and 0xFFFFFFF8 (near the top of the address space, rejected). Build them with the sanitizers, as the lesson suggests. Only when they all pass does the service go onto a development board.`,
        },
      ],
      takeaway: `Check the length you will write, test the start against the window, and compare the length with the bytes left. The edge cases (last valid byte, one past it, a range straddling the start, zero, the top of the address space) are the host tests every entry function gets before it runs on hardware.`,
    },
    `### On Armv8-M: query the hardware instead of a constant

The host-tested function used a hard-coded window. That has two problems on a real part. A constant like \`NS_RAM_BASE\` goes stale when the memory map changes. It also ignores the non-secure MPU: when an unprivileged non-secure task calls a secure service, the service shouldn't write where that task itself couldn't.

Armv8-M lets you ask the hardware instead. It provides a test-target instruction that reports the attribution and access permissions of an address. The CMSE header wraps it in \`cmse_check_address_range()\`, which returns the pointer if the whole range passes and \`NULL\` otherwise.`,
    code(CMSE_ENTRY, 'reviewed', {
      caption:
        "This shows the shape of an entry function that uses the CMSE support in GCC and Arm Compiler. It was written against Arm's CMSE toolchain requirements document. It was not compiled here, because this environment has no Armv8-M toolchain. The constants and sign_checked() are those of the previous listing. Confirm the flag names and behaviour against your toolchain's arm_cmse.h.",
      explain: [
        {
          lines: '6',
          md: `The attribute makes the compiler emit the secure-gateway veneer and the register-clearing return. Entry functions take their arguments in registers. A request with more fields than that travels in a structure, and that's why the structure itself needs checking.`,
        },
        {
          lines: '11-14',
          md: `The first question the function asks is about the request block itself. The flags ask whether the range is non-secure, and whether it's readable under the non-secure MPU configuration.`,
        },
        {
          lines: '15',
          md: 'The request is copied once into a secure local. From here on the code reads `req` and never `ns_req`. That closes the double-fetch window on every field at once.',
        },
        {
          lines: '21-26',
          md: `The request contains pointers of its own, so they get checked too. Each one is checked for the length that will actually be read or written.`,
        },
      ],
    }),
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: a correct boundary with a generous service behind it',
      md: `The hardware boundary can be configured correctly and the isolation can still fail. Teams defeat their own isolation in three recurring ways:

- **A convenience service.** Someone adds a secure entry function for manufacturing or debugging, such as "read N bytes of secure flash at offset X" or "write register R". That function hands the normal world the access the hardware denied it. So review the *list* of entry points as well as the code of each one, and remove factory-only services from production builds.
- **A peripheral on the wrong side.** A DMA controller, a flash controller or a debug-related peripheral gets left in the non-secure world. Depending on how the chip routes its bus security, that peripheral may be able to read or modify secure memory on the non-secure world's behalf. Check the assignment of each bus-mastering peripheral against the chip's security documentation.
- **Returning to trust.** Secure code calls a non-secure callback and then treats the returned value as valid. Anything that comes back from the normal world is input, and you check it the way you'd check an argument.`,
    },
    `### State leaking between worlds

Suppose you've checked every pointer. Can information still cross the boundary? It can, through state that the two worlds share. There are four kinds to watch:

- **Registers.** The compiler clears caller-visible registers on return from an entry function, and the processor clears them when a non-secure interrupt pre-empts secure code. Hand-written assembly and floating-point state need the same care, so follow the toolchain document.
- **Memory handed over.** When a buffer or peripheral changes owner, it must be cleared first.
- **Timing and power.** If a secure signing operation takes a time that depends on the key, it leaks to a non-secure caller who holds a timer. The caller needs no physical access at all. The constant-time rules from the Side channels lesson apply to every secure service, and here the adversary's stopwatch is on the same chip.
- **Error behaviour.** If "address is secure" and "address is unmapped" produce different faults or status codes, the caller can use the difference to map the secure world.`,
    {
      t: 'exercise',
      prompt: `Review this secure entry function. List every flaw that a hostile non-secure caller could use, state what each gives the caller, and describe the fix.`,
      code: FLAWED,
      hints: [
        'Go through the parameters one at a time. For each one, ask whether it is used as an index or dereferenced, and which checks come before each use.',
        "`salt_len` is a pointer into the caller's memory. Count how many times the function reads through it. Can the value it points at change between those reads?",
        'Now look at `out`. Where does it point, and who decided that? Ask the same about `salt`.',
        'Work out what the line `stats[slot]++` does when `slot` is 0x40000000.',
      ],
      solution: `There are six flaws. Take the parameters in order and you'll find them all.

1. **\`slot\` is never validated.** It's used as an index twice. \`stats[slot]++\` increments a word of secure memory that the attacker chooses, which is a write primitive of one increment per call. And \`key_store[slot]\` reads key material from a location the attacker chooses. *Fix:* reject \`slot >= 4\` before any use, and check the slot's permitted purpose.
2. **\`salt_len\` is dereferenced without checking that it points to non-secure memory.** If the caller passes a secure address, the function reads secure data and treats it as a length. *Fix:* range-check the pointer, or pass the length by value.
3. **Double fetch of \`*salt_len\`.** The function reads it for the bound, again for \`memcpy\` and again for \`kdf\`. A non-secure interrupt can enlarge it after the check, and then the copy overflows \`tmp\` on the secure stack. That's the classic stack overflow, in the most privileged code on the chip. *Fix:* read it once into a local.
4. **\`salt\` is not range-checked.** If the caller points it at secure memory, secure data gets mixed into the output, and the caller receives the output. *Fix:* check that the whole range is non-secure and readable.
5. **\`out\` is not range-checked.** The caller chooses where 32 bytes are written with secure privilege. *Fix:* check that 32 bytes there are non-secure and writable.
6. **\`tmp\` is not cleared**, and the function accepts a zero-length salt without anyone having decided whether that's allowed. *Fix:* clear temporaries, and define the minimum.

A corrected function has the shape of the \`sign_entry\` listing. It validates the slot, copies the length by value, checks both ranges with the hardware query, copies the salt in, derives into a secure temporary, copies 32 bytes out, and clears.`,
    },
    {
      t: 'worked',
      title: 'Planning the board tests for svc_sign',
      problem: `The \`svc_sign\` service from the listing has passed its host tests and is ready to try on a development board you own, provisioned with a throwaway key. Its limits are a message of 1 to 256 bytes (\`SIGN_MAX_MSG\`), a signature capacity of at least 64 bytes (\`SIG_LEN\`), both buffers inside the non-secure window, and a slot that holds a signing key. Plan the calls you make from the non-secure side, what each must produce, and the order you run them in.`,
      steps: [
        {
          ask: 'What must already be done before anything runs on the board?',
          md: `The host tests at the window edges and the fuzzing of the argument structure, both from the lesson. They are cheap, and a defect they find doesn't need a board to diagnose.`,
        },
        {
          ask: 'Which call do you make first on the board, and why?',
          md: `One valid call: a 32-byte message and a 64-byte signature buffer, both in non-secure RAM, and the signing slot. Expect \`SVC_OK\`, and verify the signature on the host with the public key. If this call fails, every rejection that follows would prove nothing, because the harness itself might be broken.`,
        },
        {
          ask: 'Which argument tests follow, and what does each return?',
          md: `Each changes one argument from the valid call:

- message address in secure RAM: \`SVC_BAD_ARG\`;
- signature address in secure RAM: \`SVC_BAD_ARG\`;
- message length 0, and 257: \`SVC_BAD_ARG\`;
- signature capacity 63: \`SVC_BAD_ARG\`;
- a slot that is not a signing key: \`SVC_DENIED\`.

None of these may change anything in secure memory, so repeat the valid call afterwards and check it still succeeds.`,
        },
        {
          ask: 'Where do the direct-access tests go, and what do you expect?',
          md: `Last, because each one stops the non-secure image and needs a reset: a non-secure read of a secure address, and a branch to a secure address that is not a gateway. Each must end in a fault handled by the secure side, never in data. Keep debug open on this board while you test, so that a mistake in the fault handling can still be investigated and the images reflashed.`,
        },
      ],
      takeaway: `Prove the harness with one good call, then change one argument per test, then run the tests that stop the image. Use a development board with a throwaway key, never a unit that holds production keys.`,
    },
    `## How you detect a weak boundary

When you review a TEE design, yours or someone else's, work through these five checks:

- List every entry point, using the linker map or the import library. Does each one have an owner, a purpose and a review record?
- Inspect the NSC region in the secure image's disassembly. It should contain veneers and nothing else.
- Compare the attribution configuration in the boot code with the linker scripts of both images. Every secure section must fall inside a secure region. Watch for a gap left non-secure because region bounds were rounded.
- For each entry function, ask where each pointer is checked and for what length, and whether anything is read from non-secure memory more than once.
- For each peripheral and interrupt, ask which world owns it, and whether it can master the bus.

## Verifying the defence

Review tells you what the design intends. Tests tell you what it does. Use four kinds:

- **Host tests of the service logic**, like the ones above, at the boundaries: the first and last byte of the window, one past it, a wrapping length, a zero length. Build them with the sanitizers from the Buffer overflows lesson.
- **Fuzz the secure API** on the host, with the entry functions' argument structures as the input. The secure side is small, so this is cheap.
- **Negative tests on a development board you own.** From non-secure code, read a secure address, branch to a secure address that isn't a gateway, and call each entry with secure pointers for input and output. Each attempt must end in a fault handled by the secure side, or in a clean error. You should see the non-secure image stopped or the error returned, never data.
- **Timing check** of key-dependent services from the non-secure side, using the two-class method from the Side channels lesson.

## Harder application: the same sensor on RISC-V

This one is for you to work through. Port the connected sensor to a RISC-V microcontroller that offers M-mode, U-mode and eight PMP entries, with no world-style extension.

First sketch the design. It should say:

- which code runs in M-mode;
- how running in U-mode affects the RTOS kernel;
- which PMP entries you would lock at boot, and what each one covers;
- how a signing request travels from an application task to the key and back.

Then compare your result with the Armv8-M design on three points: the size of the trusted code, what a kernel bug in the normal world can reach, and what stays the same in the review of the request interface.

Finally, state what you would look up in the chip manual before committing to the design.`,
    {
      t: 'refs',
      items: [
        {
          title: 'Arm: Armv8-M Architecture Reference Manual (DDI 0553)',
          url: 'https://developer.arm.com/documentation/ddi0553/latest',
          note: 'The authority on security states, attribution, and gateway and return behaviour',
        },
        {
          title: 'Arm: TrustZone technology for Armv8-M Architecture',
          url: 'https://developer.arm.com/documentation/100690/latest',
          note: 'An introduction that stays at the level of concepts',
        },
        {
          title:
            'Arm C Language Extensions, including the Armv8-M Security Extensions requirements on development tools (CMSE)',
          url: 'https://arm-software.github.io/acle/',
          note: 'Defines the entry and call attributes and the address-range checks in arm_cmse.h',
        },
        { title: 'Trusted Firmware-M documentation', url: 'https://trustedfirmware-m.readthedocs.io/' },
        {
          title: 'OP-TEE documentation',
          url: 'https://optee.readthedocs.io/',
          note: 'The trusted OS for Cortex-A that this lesson mentions',
        },
        {
          title: 'RISC-V International: ISA manual (privileged architecture, PMP chapter)',
          url: 'https://github.com/riscv/riscv-isa-manual',
        },
        { title: 'CWE-822: Untrusted Pointer Dereference', url: 'https://cwe.mitre.org/data/definitions/822.html' },
        {
          title: 'CWE-367: Time-of-check Time-of-use (TOCTOU) Race Condition',
          url: 'https://cwe.mitre.org/data/definitions/367.html',
        },
        {
          title: 'CWE-441: Unintended Proxy or Intermediary ("Confused Deputy")',
          url: 'https://cwe.mitre.org/data/definitions/441.html',
        },
        {
          title: 'CWE-1189: Improper Isolation of Shared Resources on System-on-a-Chip (SoC)',
          url: 'https://cwe.mitre.org/data/definitions/1189.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'On an Armv8-M processor with the Security Extension, the non-secure RTOS kernel runs privileged. What can it do to memory attributed as Secure?',
      kind: 'arch',
      choices: [
        {
          t: 'Nothing directly; any access faults',
          ok: true,
          why: `Security state is a separate axis from privilege. Privileged non-secure code is still non-secure, and attribution is checked against the state of the code that makes the access.`,
        },
        {
          t: 'Read it but not write it, because privilege grants read access everywhere',
          why: `Privilege is evaluated inside a world, by that world's MPU. It gives code no rights over memory attributed to the other world.`,
        },
        {
          t: 'Access it freely once it reprograms the SAU, because the kernel is privileged',
          why: `The attribution unit can only be configured from the Secure state. Non-secure code can't change the map, whether it's privileged or not.`,
        },
        {
          t: 'Access it only while interrupts are disabled, because the check runs in an exception',
          why: `The hardware checks attribution on every access. Whether interrupts are masked has no effect on that check.`,
        },
      ],
    },
    {
      q: 'Non-secure code branches to an address in the middle of a secure function, hoping to skip its checks. Why does this fail on Armv8-M?',
      kind: 'arch',
      choices: [
        {
          t: 'Entry from non-secure code must land on a gateway instruction in NSC memory',
          ok: true,
          why: `A branch to any other secure destination raises a fault. So the set of gateways is the complete list of ways in.`,
        },
        {
          t: "The secure function's address is hidden from the non-secure linker, so it cannot be found",
          why: `Addresses aren't secrets. An attacker can guess them or learn them from a firmware image. The protection has to hold when the address is known.`,
        },
        {
          t: 'The non-secure MPU marks all secure addresses as execute-never by default',
          why: `The non-secure MPU is controlled by non-secure privileged code, and the design doesn't trust that code. The rule is enforced by the processor's security-state logic.`,
        },
        {
          t: 'Secure functions verify the return address before doing any work, in software',
          why: `A software check inside the function is exactly the kind of thing a jump into the middle would skip. The enforcement happens in hardware, at the branch.`,
        },
      ],
    },
    {
      q: 'Which item most clearly does **not** belong in the secure world of a connected sensor?',
      kind: 'security',
      choices: [
        {
          t: 'The TLS record parser handling data from the network',
          ok: true,
          why: `It's large, and it processes hostile input. If you place it inside, you've put the most exposed code next to the keys. The secure side should perform only the private-key operation that the handshake needs.`,
        },
        {
          t: 'The routine that verifies an update image before it is installed',
          why: `If the normal world could bypass verification, a compromise would persist across reboots. So this check has to survive a normal-world compromise.`,
        },
        {
          t: 'The anti-rollback counter and its update logic',
          why: `If the normal world could lower the counter, it could reinstall an old vulnerable image. So the counter needs the same protection as verification.`,
        },
        {
          t: 'The code that measures the non-secure image and signs an attestation report',
          why: `Suppose the report were generated by the software it describes. Once that software is compromised, it could forge the report. So the report must be produced from outside it.`,
        },
      ],
    },
    {
      q: 'What is wrong with this secure entry function, apart from anything about `slot`?',
      code: C`
int32_t __attribute__((cmse_nonsecure_entry))
get_pubkey_entry(uint32_t slot, uint8_t *out, const uint32_t *out_len)
{
    if (!ns_range_ok((uint32_t)out_len, 4u)) return -1;
    if (!ns_range_ok((uint32_t)out, *out_len)) return -1;     /* A */
    if (*out_len < 64u) return -1;                            /* B */
    memcpy(out, pubkey[slot], *out_len);                      /* C */
    return 0;
}`,
      kind: 'code',
      choices: [
        {
          t: 'The length is fetched three times and may differ; C can read past the 64-byte key',
          ok: true,
          why: `Lines A, B and C each read non-secure memory again. If the caller raises the value before C runs, the copy carries secure bytes beyond the public key out to the caller. The fix is to read the length once into a local and copy exactly 64 bytes.`,
        },
        {
          t: 'A public key is being returned, and secure code must never output key material',
          why: `Public keys are meant to be distributed, so there's no harm in this value leaving. What you should look at is how many bytes leave, and where they come from.`,
        },
        {
          t: 'Line A checks `out` before line B checks the minimum, and the order makes the range check void',
          why: `Either order would be fine if both checks used the same stable value. So the order isn't the defect. Ask instead whether the value is stable.`,
        },
        {
          t: '`out_len` is `const`, so the compiler caches the first read and the checks are skipped',
          why: "`const` forbids writes through this pointer in this function, and that is all it does. It promises nothing about the memory staying constant, and the caller's world can change that memory at any time.",
        },
      ],
    },
    {
      q: 'A secure signing service is constant in its memory accesses and validates every argument, but its run time varies with the private key. A non-secure attacker has code execution and a hardware timer. What follows?',
      kind: 'security',
      choices: [
        {
          t: 'The key can leak through timing measured from the normal world',
          ok: true,
          why: `Isolation controls who can access memory. It doesn't stop anyone observing how long something takes. The caller can time each request precisely, so the service needs constant-time code.`,
        },
        {
          t: 'Nothing, because the timer is a non-secure peripheral and cannot observe secure execution',
          why: `The timer keeps counting while secure code runs. If you read it before a call and again after, you've measured the call.`,
        },
        {
          t: 'Nothing, because the processor clears registers on return and that removes all leakage',
          why: `Clearing registers removes leftover values. Elapsed time isn't held in a register, so there's nothing to clear.`,
        },
        {
          t: 'The attacker needs an oscilloscope first, because timing channels are physical attacks',
          why: `To measure timing you need only a clock and a way to trigger the operation. Software running on the chip has both.`,
        },
      ],
    },
    {
      q: 'How does a RISC-V M-mode/U-mode design with PMP differ most from Armv8-M TrustZone for a team porting an RTOS?',
      kind: 'arch',
      choices: [
        {
          t: 'The RTOS kernel must leave the top privilege level and run behind PMP',
          ok: true,
          why: `RISC-V has one privilege ladder, and the monitor needs the highest rung on it. On Armv8-M, the non-secure kernel keeps its privileged mode inside its own world.`,
        },
        {
          t: 'PMP entries protect only flash, so RAM-held keys need an external secure element',
          why: `A PMP entry covers an address range and sets read, write and execute permissions for it. It doesn't matter what type of memory is mapped there.`,
        },
        {
          t: 'RISC-V has no trap mechanism, so the worlds must communicate through shared memory only',
          why: `Environment calls, interrupts and exceptions all trap to a handler in a higher mode. That trap is how a request reaches the monitor.`,
        },
        {
          t: 'PMP rules are fixed in silicon by the chip vendor and cannot be set by boot code',
          why: `Machine-mode software programs PMP through control and status registers. Locking an entry is a choice that software makes at boot.`,
        },
      ],
    },
    {
      q: 'A team adds a secure entry function `dbg_read_secure(addr, len, out)` to help factory test, and leaves it in the production image. Every pointer argument is correctly range-checked. What is the state of the isolation?',
      kind: 'concept',
      choices: [
        {
          t: 'Defeated: the service performs the access the hardware forbids',
          ok: true,
          why: 'Validating `out` does not help when the whole purpose of the function is to copy secure memory out. The list of services is part of the boundary.',
        },
        {
          t: 'Intact, because all arguments are validated and that is what the boundary requires',
          why: `Argument checks stop a service from being abused beyond its purpose. Now think about what this service's purpose is.`,
        },
        {
          t: 'Intact, because only code that knows the function exists can call it',
          why: `Entry points are listed in the import library, and they're visible in the image. Keeping a name obscure is not a control.`,
        },
        {
          t: 'Weakened only for the address range the factory used, since other addresses were never tested',
          why: `The function takes any address the caller supplies. What the factory happened to request doesn't limit what it will serve.`,
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { NS_RANGE };
