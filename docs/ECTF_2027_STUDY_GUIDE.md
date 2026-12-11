# eCTF 2027 Study Guide for Beginners: Securing a UAV Bootloader

A study guide for people who are new to electronics and new to security, and who are about to take part in the
MITRE Embedded Capture the Flag (eCTF) competition.

This guide is independent. It is not written, reviewed or endorsed by The MITRE Corporation, and it contains no
official competition material. The official sources are <https://ectf.mitre.org> and the rules site
<https://rules.ectf.mitre.org>. When this guide and the official rules disagree, the rules are right.

## How to read this guide

**What is known about 2027.** This guide was written before the 2027 kickoff. It relies on two public facts:
the competition has a Design Phase followed by an Attack Phase, and the 2027 challenge is to design and implement
a secure bootloader for an unmanned aerial vehicle (UAV). The detailed 2027 rules (the exact requirements, the
hardware, the scoring table, the dates and the flags) are released at kickoff and are **not** in this guide.

**Three labels are used throughout:**

- **[2027 assumption]** marks a guess about how the 2027 competition will work. Treat every one as unconfirmed
  until you have read the 2027 rules.
- **[Past year]** marks a fact about an earlier competition, taken from MITRE's public rules site or public
  code repositories. Past years show the style of the competition. They do not tell you the 2027 rules.
- **Check the rules** marks a point where the answer depends on the current year's rules and you must look it up.

Everything without a label is general embedded-security knowledge that holds whatever the rules say.

**Order.** The seven parts build on each other. Each ends with self-check questions; the answers are near the
end of the guide. A glossary and a checklist for the first two weeks after kickoff follow.

**No hardware results.** Nothing in this guide was run on physical hardware. The short C examples were compiled
and run on a desktop computer only.

---

## Part 1. Orientation

### 1.1 What eCTF is

A normal "capture the flag" security contest gives you someone else's broken system and asks you to break in.
eCTF is different in two ways. First, it is about **embedded systems**: small computers built into devices,
rather than websites or desktop programs. Second, you spend most of the competition **building**. Your team
designs and writes a secure system first, and only then attacks the systems that other teams built.

A **flag** is a secret string of text. Capturing a flag proves you achieved something, either a milestone in
your own design work or a successful attack on another team's design. You submit the flag to a scoreboard and
receive points.

### 1.2 The two phases

**Design Phase.** MITRE publishes a set of **functional requirements** (what the system must do) and
**security requirements** (what an attacker must not be able to do). MITRE also provides a **reference design**:
a working example that meets the functional requirements. The reference design deliberately makes no attempt at
security. The rules site describes it as a design that "intentionally does not attempt to meet any security
requirement." Your team's job is to build a design that does both.

**Handoff.** To leave the Design Phase you submit your design to the organisers, and it must pass their testing.
This step is called **Handoff**.

**Attack Phase.** Designs that pass Handoff are given to the other teams, who try to capture flags from them.
You do the same to theirs. A team that reaches the Attack Phase late has less time to attack and less time to
earn points.

### 1.3 What Handoff tested in 2026, and why it matters

**[Past year]** In 2026 the process was as follows (source: the Handoff page of the 2026 rules):

1. The design first had to pass an **Automated Testing Service** run by the organisers.
2. The team finalised its documentation and submitted its code repository. Only source code and documents
   checked into the repository counted.
3. The organisers built the design themselves and ran functional tests, then accepted or rejected it within
   about two business days.
4. After acceptance, the team could no longer modify the design.

The 2026 rules also say that Handoff "does not test your design for Security Requirements."

Two lessons follow, and they are likely to hold in any year:

- **Passing Handoff means your design works. It does not mean your design is secure.** Nobody checks your
  security before the attackers do. You must test it yourselves.
- **A design that is secure but fails the functional tests earns nothing in the Attack Phase**, because it never
  gets there. Working comes first, then secure, and both are required.

**[2027 assumption]** Handoff in 2027 will work in a broadly similar way. Check the rules for the actual steps
and dates.

### 1.4 How scoring worked in 2026

**[Past year]** The 2026 scoring system (source: the scoring pages of the rules site) had three parts:

| Kind of points      | How they were earned in 2026                                                                                                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Design Phase points | Small milestone flags during the Design Phase (for example for submitting a design document), worth full value by a deadline and half after it. A larger award for the final design submission. |
| Attack Phase points | The majority of all points. **Offensive** points for capturing flags from other teams' designs. **Defensive** points that accrue for every hour each of your own flags remains uncaptured.      |
| Other points        | Documentation quality, a poster session judged by a panel, and other opportunities the organisers announced.                                                                                    |

In 2026 a captured attack flag also had to be backed by a written description of the attack before it counted.

What to take from this, as a way of thinking and not as the 2027 scoring table:

- Defence earns points over time, so **entering the Attack Phase early with a design that holds** is valuable.
- Clear documentation was scored directly. It is also how your own team keeps track of what it built.
- **Check the rules** for the 2027 point values, deadlines and tie-breaks. Do not plan from the 2026 numbers.

### 1.5 How to approach MITRE's reference design

The reference design is the single most useful thing you receive at kickoff. Treat it as three things at once.

**It is the specification in executable form.** If you are unsure what a requirement means, see what the
reference design does. Get it building and running before you change a single line.

**It is your test baseline.** Any functional test you write should pass on the unmodified reference design. If a
test fails there, the test is wrong.

**It is a catalogue of what not to do.** Because it makes no attempt at security, reading it with the security
requirements beside you is an exercise in finding weaknesses. For each security requirement, ask "what in this
code stops an attacker from doing that?" The answer will usually be "nothing", and that list becomes your
work plan.

A reading method that works for beginners:

1. Build it and run it exactly as the instructions say. Write down every step that was unclear.
2. Find where the program starts and follow one complete operation from start to finish, on paper.
3. Draw a diagram: boxes for each part (the device, the computer tools, anything else), arrows for every message
   that passes between them.
4. Mark every arrow where data arrives from outside the device. Those are the places an attacker can reach.
5. For each security requirement, write one sentence on how the reference design fails it.

**[Past year]** MITRE has run bootloader challenges before, and the insecure reference designs are public:

- 2017: a secure bootloader on an Atmel ATmega1284P microcontroller.
  <https://github.com/mitre-cyber-academy/2017-ectf-insecure-example>
- 2022: "SAFFIRe" (Secure Avionics Flight Firmware Installation Routine), a bootloader that installs protected
  firmware and configuration images, on a Texas Instruments Tiva TM4C123GH6PM microcontroller.
  <https://github.com/mitre-cyber-academy/2022-ectf-insecure-example>

Reading these before kickoff is good practice for the method above. **[2027 assumption]** The 2027 challenge
will resemble them in general shape (a bootloader on the device, plus tools on a computer that prepare and send
firmware). The 2027 hardware, requirements and interfaces may be entirely different.

### Self-check 1

1. Your design passes Handoff. What does that tell you about its security?
2. Why is the reference design useful even though you will replace most of its security-relevant code?
3. A teammate wants to plan your schedule around the 2026 point values. What do you say?

---

## Part 2. Foundations

### 2.1 Embedded systems and microcontrollers

An **embedded system** is a computer built into a device to do one job: the controller in a washing machine, a
car's brake unit, the flight controller of a drone. It has no screen or keyboard of its own in most cases.

At its centre is a **microcontroller** (MCU): a single chip that contains a processor, memory and connections
to the outside world. A laptop has these as separate parts; a microcontroller has small versions of all of
them in one package costing a few dollars.

_Analogy:_ a laptop is a general-purpose workshop; a microcontroller is a single tool with a small brain inside.
_Where it breaks down:_ a tool does one fixed thing, while a microcontroller does whatever its program says, and
that program can be replaced. Replacing it is exactly what a bootloader is for.

A **UAV** (unmanned aerial vehicle, or drone) contains embedded systems that read sensors and drive motors. If
an attacker can replace the program in its flight controller, they control the aircraft. That is why the
software-update path of a UAV matters so much.

### 2.2 The minimum electronics you need

You do not need circuit theory for this competition. You need five ideas.

- **Voltage** is electrical "pressure". Digital chips treat a low voltage on a wire as 0 and a high voltage
  (commonly 3.3 volts) as 1. Everything a chip sends or receives is a pattern of these two levels over time.
- A **pin** is one of the metal legs of the chip. Each carries one signal in or out.
- The **clock** is a steady pulse that sets the pace of the processor. Each tick, the processor takes a step.
  This matters later: attacks in Part 5 work by disturbing the power or clock for an instant.
- A **serial port (UART)** is the simplest way two devices talk: one wire each way, sending one bit at a time
  at an agreed speed. In past eCTF years the computer tools talked to the device over a serial link.
  **[2027 assumption]** Something similar will be used in 2027. Check the rules.
- A **debug port** (common standards are called JTAG and SWD) is a set of pins that lets a developer's computer
  stop the processor, read its memory and load new programs. It is essential during development and a serious
  risk if left open afterwards (Part 4).

### 2.3 Memory: flash and RAM

A microcontroller has two main kinds of memory.

- **Flash** keeps its contents when power is removed. The program lives here, together with any stored data
  such as keys and version numbers. Writing to flash is slow and is done in blocks.
- **RAM** is fast working memory that is lost when power is removed. Variables live here while the program
  runs.

Every byte of both has an **address**, a number that identifies its position. The processor reads and writes
memory by address.

_Analogy:_ flash is a printed book, RAM is a whiteboard. _Where it breaks down:_ the "book" can be erased and
reprinted by the program itself, which is how updates work and also how attacks persist.

### 2.4 Firmware

**Firmware** is the program stored in a device's flash. It is written in a language such as C, then translated
by a **compiler** into the raw instructions the processor executes. The result is a file of bytes called an
**image** or **binary**. Putting an image into the device's flash is called **flashing**.

### 2.5 How a device boots

When power is applied, or the device is reset, the processor always starts at the same fixed place in memory.
The sequence is roughly:

1. Power arrives and the chip waits for the voltage to become stable.
2. The processor begins executing at its fixed starting address.
3. On many chips, a small program built into the chip by the manufacturer runs first. It lives in **ROM**,
   memory that cannot be changed after manufacture.
4. The **bootloader** runs.
5. The bootloader hands control to the main firmware (the **application**), which runs until the next reset.

Each stage starts the next. Whichever stage runs first decides what runs after it.

### 2.6 What a bootloader does

A bootloader is a small program with two jobs:

- **Update:** receive a new firmware image from outside (for example over the serial port) and write it into
  flash.
- **Boot:** decide whether the firmware in flash should be run, and if so, jump to it.

A plain bootloader does these without asking questions. It writes whatever it is sent and runs whatever it
finds. A **secure bootloader** checks first: is this firmware really from the party allowed to issue it, has it
been altered, and is it a version that should still be accepted?

_Analogy:_ the bootloader is a doorkeeper who decides who enters the building each morning.
_Where it breaks down:_ a human doorkeeper can notice that something "seems wrong". A bootloader checks exactly
what its code says and nothing else. If the code forgets one check, that check never happens.

### 2.7 Why the bootloader is a high-value target

- **It runs first.** Everything that runs later is chosen by it. If it can be persuaded to run an attacker's
  firmware, every protection inside the genuine firmware is irrelevant.
- **It handles data from outside.** The update path takes bytes from a cable and writes them into the device's
  permanent memory. Any mistake in handling those bytes is reachable by an attacker.
- **It holds or uses secrets.** Checking and decrypting firmware requires keys, and the bootloader is where
  they are used.
- **It is hard to replace.** A flaw in the application can be fixed by an update. A flaw in the thing that
  performs updates is much harder to fix.

This idea has a name: the **chain of trust**. Each stage verifies the next before running it, and the first
link is the **root of trust**, the part you must simply trust because nothing checks it.

_Analogy:_ a chain is only as strong as its weakest link. _Where it breaks down:_ links in a real chain are
all loaded at once; here the first link matters most, because breaking it removes all the others.

### Self-check 2

1. What is the difference between flash and RAM, and which one holds the firmware?
2. What are the two jobs of a bootloader?
3. Give two reasons why an attacker would rather find a flaw in the bootloader than in the application.

---

## Part 3. Cryptography for builders

You will use cryptography in this competition; you will not invent any. The aim of this part is to know what
each tool guarantees, so that you choose the right one and use it correctly.

### 3.1 The one rule

**Use a vetted library and a standard algorithm. Never design your own.** A **vetted library** is one that is
widely used and has been examined by specialists. Home-made schemes fail in ways their authors cannot see, and
in eCTF they will be read by many motivated attackers. **Check the rules** for which libraries and languages
are permitted.

Using a library correctly is still your responsibility. Most real failures are in how the pieces are joined
together, and that part you write yourself.

### 3.2 Three goals

- **Confidentiality:** outsiders cannot read the data.
- **Integrity:** the data has not been changed.
- **Authenticity:** the data really comes from who it claims to come from.

Beginners often assume that encryption provides all three. It does not. Encryption alone gives confidentiality
only.

### 3.3 Hashing

A **hash function** takes any amount of data and produces a short, fixed-size value called a **digest** (for
example 32 bytes with SHA-256). The same input always gives the same digest, a tiny change in the input gives a
completely different digest, and it is infeasible to find two inputs with the same digest or to work backwards
from digest to input.

_Analogy:_ a fingerprint of the data. _Where it breaks down:_ anyone can compute it. If an attacker changes the
firmware, they can simply compute a new digest to go with it. A hash on its own detects accidents, not attacks.

### 3.4 Encryption

**Encryption** scrambles data using a **key** so that only someone with the right key can unscramble it.

- **Symmetric** encryption uses the same key to encrypt and decrypt. AES is the usual algorithm.
- **Asymmetric** cryptography uses a pair of keys: a **private key** that is kept secret and a **public key**
  that can be given to anyone.

_Analogy:_ a locked box. _Where it breaks down:_ a locked box protects against tampering as well as reading.
Plain encryption does not. With some modes of encryption an attacker can flip chosen bits of the hidden content
without knowing the key, and the device will decrypt the altered data without complaint.

### 3.5 Digital signatures

A **digital signature** is created with a private key and checked with the matching public key. A valid
signature proves two things: the data was signed by the holder of the private key, and it has not changed since.

This fits a bootloader well. The firmware is signed on a computer that holds the private key. The device only
needs the public key to check it. Since a public key is not a secret, an attacker who reads it out of the device
still cannot sign anything.

_Analogy:_ a handwritten signature or wax seal. _Where it breaks down:_ a handwritten signature looks the same
on every document, so it can be copied. A digital signature is computed from the document's contents, so it is
valid for that exact data and nothing else.

A related tool is the **message authentication code** (MAC), such as HMAC. It gives the same guarantee using one
shared secret key. The difference matters: with a MAC, the device holds the same key that creates valid tags, so
anyone who extracts that key from a device can forge.

### 3.6 Authenticated encryption

**Authenticated encryption** combines encryption with an integrity check in one operation. Common choices are
AES-GCM and ChaCha20-Poly1305. Decryption either returns the original data or reports failure; it never returns
altered data. If you need confidentiality, this is the tool to reach for.

Two rules that are easy to break:

- Each encryption needs a **nonce**, a "number used once". Reusing a nonce with the same key can destroy the
  protection completely. Read your library's documentation on how to supply it.
- **Do not use any decrypted data until the check has passed.** A bootloader that writes decrypted firmware to
  flash chunk by chunk, and checks authenticity only at the end, has already stored unverified data.

### 3.7 Which tool for which requirement

| You need                             | Tool                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------- |
| Detect accidental corruption         | Hash or checksum                                                                  |
| Only authorised firmware is accepted | Digital signature (or MAC) checked before use                                     |
| Firmware contents stay secret        | Authenticated encryption                                                          |
| Old firmware cannot be reinstalled   | A version number covered by the signature, compared with a stored value (Part 4)  |
| Unpredictable values (keys, nonces)  | A cryptographically secure random number generator; check what your chip provides |

### 3.8 Key storage

Cryptography moves the problem from "protect the data" to "protect the key". For every key in your design,
answer four questions:

1. **Where is it created?** Usually on a computer during the build, by a tool.
2. **Where is it stored?** On the device it is somewhere in flash unless the chip offers something better.
3. **Who can read it?** Anyone with the debug port open, any code running on the device, and anyone with the
   source repository if it was committed there.
4. **What happens if one device's key leaks?** If every device shares one key, one leak breaks them all. If
   each device has its own, the damage is limited to that device.

Practical habits:

- Prefer designs where the device holds only public keys for the most important check.
- Never write a key into source code. Generate keys at build time and keep them out of version control.
- Where a symmetric key is unavoidable, consider a different key per device or per purpose.
- Find out what key-protection features your chip has. **Check the rules** and the chip's documentation; this
  depends entirely on the 2027 hardware, which this guide does not know.

### Self-check 3

1. A bootloader stores a SHA-256 digest next to the firmware and refuses to boot if they do not match. Why does
   this not stop an attacker?
2. Why is a signature often a better fit than a MAC for checking firmware on a device an attacker can hold?
3. What does authenticated encryption give you that plain encryption does not?

---

## Part 4. Defending the design

### 4.1 Start from a threat model

A **threat model** is a short written answer to three questions: what are we protecting, from whom, and what can
that person do? Write it before writing code. The year's security requirements and attack scenarios give you
most of it.

**[2027 assumption]** For a bootloader challenge, expect an attacker who can hold the device, connect to all of
its interfaces, send it any bytes, read all of your source code and documentation, and possibly obtain valid
firmware images. Whether they also hold keys or legitimate credentials for some scenario depends on the rules.
Check the rules for the exact attacker capabilities in each scenario.

Note what that list implies: **your source code is not secret.** In 2026 the rules required all source and
documentation to be shared and forbade deliberately obscuring it. Security must come from keys and correct
checks, never from hoping nobody reads the code.

### 4.2 Secure boot: verify before you run

**Secure boot** means the bootloader checks the firmware's authenticity before handing over control. The
principle is short and the details are where designs fail.

- **Verify everything that will be used.** The signature must cover the firmware itself and its **header**: the
  small block of information in front of it, such as its size, version and where it should be loaded. If the
  size is outside the signature, an attacker can change the size.
- **Verify what you will actually run.** Check the copy in flash that the processor will execute. If you verify
  the data as it arrives and then write it somewhere, make sure nothing can change between check and use.
- **Verify on every boot**, not only at install time. Flash contents can be changed by other means.
- **Fail closed.** If any check fails or anything unexpected happens, do not boot the firmware. Structure the
  code so that "not verified" is the starting state and only a complete success changes it.
- **Do not leave a half-installed image bootable.** If an update is interrupted or rejected, the device should
  end in a known state.

One caution: in 2026 the rules said a design may not permanently lock or "brick" itself. A design that refuses
bad firmware is correct; a design that can be made permanently useless by one bad message may break the rules.
**Check the rules** on this for 2027.

### 4.3 Protecting secrets and keys

- Keep the number of secrets on the device as small as the requirements allow.
- Erase secrets from RAM once they have been used. Be aware that compilers may remove a "pointless" clearing of
  memory; libraries provide functions designed to survive this.
- Never send secrets, or data derived directly from them, in error messages or debug output.
- Do not let the application read bootloader secrets unless the requirements need it. Some chips can block
  access to regions of flash after the bootloader finishes. Check your chip's documentation.

### 4.4 Anti-rollback

Suppose version 1 of the firmware has a flaw and version 2 fixes it. Version 1 still carries a perfectly valid
signature. If the bootloader accepts any correctly signed firmware, an attacker can reinstall version 1 and use
the old flaw. This is a **rollback** (or downgrade) attack.

The defence has three parts:

1. Put a **version number** in the firmware header, inside the signed area.
2. Store the highest version installed so far in flash, somewhere the application and the update path cannot
   lower.
3. Reject any firmware whose version is lower than the stored one, and update the stored value only **after**
   the new firmware has been fully verified.

```c
/* Returns 1 if the candidate firmware may be installed. */
int version_allowed(uint32_t candidate, uint32_t stored_minimum)
{
    return candidate >= stored_minimum;
}
```

The code is one line. The hard parts are around it: making sure the version being compared is the signed one,
and making sure the stored value cannot be reset. **Check the rules** for whether 2027 requires version
control, and for any special cases the requirements define.

### 4.5 Disabling debug interfaces

The debug port from Part 2 can read all of flash, including keys, and can load any program. Leaving it open is
equivalent to having no protection at all.

Most microcontrollers can restrict or disable debug access, with settings that range from "open" through
"protected by a password" to "permanently off". What exists, how it is set and whether it can be undone are
specific to the chip. Three points apply everywhere:

- Decide early how the final build locks debug access, and test that build. Teams that develop for weeks with
  debugging open and lock it on the last day discover problems too late.
- Check that the lock is applied by the build that the organisers will run, not only on your own bench.
- **Check the rules.** The competition may impose its own requirements on how devices are provisioned and what
  may be locked.

Also remove development conveniences: test commands, verbose logging and any "skip verification" switch.

### 4.6 Memory-safe C

Most embedded firmware is written in C. C gives you direct access to memory and does not check what you do with
it. That is the source of the most common serious flaws in eCTF designs, so here are the C ideas you need.

**Variables and addresses.** Every variable lives at some address in memory. A **pointer** is a variable whose
value is an address. Through a pointer you can read or write whatever is at that address.

_Analogy:_ a pointer is a street address written on a slip of paper. _Where it breaks down:_ nothing stops you
writing down an address that does not exist, or the address of someone else's house, and C will go there anyway.

**Arrays and buffers.** An **array** is a row of values stored next to each other. A **buffer** is an array used
to hold data temporarily, for example bytes arriving from the serial port.

```c
uint8_t buf[64];   /* room for exactly 64 bytes: buf[0] to buf[63] */
```

C does not remember the size for you. If the code writes to `buf[64]` or beyond, it writes into whatever happens
to be stored next. That is a **buffer overflow**.

_Analogy:_ writing past the last line of a form and onto the next form in the pile.
_Where it breaks down:_ on paper you would see the mess. In memory nothing visible happens; the neighbouring
data silently changes.

**Why an overflow is dangerous.** Local variables live in an area of RAM called the **stack**. The stack also
holds the **return address**: the place the processor will go back to when the current function ends. If a
buffer on the stack overflows, the extra bytes can overwrite neighbouring variables (for example one that
records "verified: yes or no") or the return address itself, which lets the sender choose what code runs next.

**The classic mistake** is trusting a length that came from outside:

```c
/* UNSAFE: len comes from the sender and is never checked */
uint8_t  buf[64];
uint16_t len = read_u16();     /* sender chooses any value up to 65535 */
read_bytes(buf, len);          /* writes len bytes into a 64-byte buffer */
```

```c
/* SAFE: reject anything that does not fit */
uint8_t  buf[64];
uint16_t len = read_u16();
if (len > sizeof(buf)) {
    return ERR_TOO_LONG;
}
read_bytes(buf, len);
```

**Integer overflow.** Numbers in C have fixed sizes. A 32-bit unsigned number that goes past its maximum wraps
round to a small value. This defeats checks that add before comparing:

```c
/* UNSAFE: offset + len can wrap round and pass the check */
if (offset + len > SLOT_SIZE) { return ERR_RANGE; }

/* SAFE: written so that nothing can wrap */
if (offset > SLOT_SIZE || len > SLOT_SIZE - offset) { return ERR_RANGE; }
```

**Habits that prevent most of this:**

- Every write into a buffer is preceded by a check against that buffer's real size. Use `sizeof`, not a number
  typed by hand.
- Avoid functions that do not take a size, such as `strcpy`, `sprintf` and `gets`.
- Give every variable a value when you declare it.
- Turn on compiler warnings (`-Wall -Wextra`) and fix every one.
- Keep the bootloader small. Code that does not exist cannot contain a flaw.
- **Check the rules** on permitted languages. If a memory-safe language such as Rust is allowed and someone on
  the team knows it, that is worth a serious discussion. It removes this class of flaw but not the others in
  this guide.

### 4.7 Validate all input

Treat every byte that arrives from outside the device as written by an attacker. That includes the serial port,
the contents of an update, and data read back from flash that an earlier stage did not verify.

For every field you read, decide the acceptable values and reject everything else:

- **Lengths:** not larger than the destination, and not smaller than the minimum that makes sense.
- **Addresses and offsets:** inside the region meant for firmware, and never inside the bootloader itself.
- **Command codes and types:** one of the known values; anything else is an error.
- **Order of operations:** a message that only makes sense after another one is rejected if it arrives first.
- **Timing:** a sender who stops halfway must not leave the device stuck forever.

Do the cheap structural checks first, verify authenticity next, and only then act on the content. Parsing
complicated data before it has been authenticated gives an attacker more code to aim at.

### Self-check 4

1. A bootloader verifies the signature over the firmware body but reads the firmware's length from an unsigned
   header. What can go wrong?
2. Why does a valid signature not prevent a rollback attack, and what does?
3. What is wrong with `if (offset + len > SLOT_SIZE)` as a range check?

---

## Part 5. Physical and side-channel threats

So far the attacker has sent bytes. An attacker who holds the device can also **measure** it and **disturb**
it. This part explains the ideas so that you can recognise the risks and build sensible habits. Performing
these attacks needs equipment and practice beyond a beginner's first year; understanding them does not.

**Check the rules** for which physical attacks are in scope in 2027 and what equipment is allowed.

### 5.1 Side channels

A **side channel** is information that leaks through how a device behaves, as opposed to what it outputs: how
long it takes, how much power it draws, what radio noise it emits.

_Analogy:_ working out which key someone pressed on a door keypad from the sound and rhythm, without seeing
the code. _Where it breaks down:_ real side-channel signals are faint and noisy. Attackers usually need many
measurements and statistics, not one observation.

### 5.2 Timing: why a normal `memcmp` leaks

`memcmp` is the standard C function for comparing two blocks of memory. For speed, it stops at the first byte
that differs. That means the time it takes depends on how many leading bytes matched.

Suppose a device compares a received 32-byte authentication value against the correct one using `memcmp`. An
attacker who can time the response can try all 256 values for the first byte and see which one takes slightly
longer, because the comparison went on to byte two. Then the same for the second byte, and so on. Instead of
an impossible number of guesses for the whole value, they need at most 256 per byte.

The defence is a **constant-time comparison**: one that always examines every byte and takes the same time
whether the inputs match or not.

```c
#include <stddef.h>
#include <stdint.h>

/* Returns 1 if the two blocks are equal, 0 otherwise.
   The running time does not depend on where they differ. */
int ct_equal(const uint8_t *a, const uint8_t *b, size_t n)
{
    uint8_t diff = 0;
    for (size_t i = 0; i < n; i++) {
        diff |= (uint8_t)(a[i] ^ b[i]);
    }
    return diff == 0;
}
```

The `^` operator gives zero only when two bytes are equal, and `|=` collects any non-zero result. The loop has
no early exit. In practice, prefer the constant-time comparison supplied by your cryptographic library, since a
compiler can occasionally transform hand-written code in ways that reintroduce a timing difference.

The general rule: **anything that depends on a secret should take the same time and follow the same path
whatever the secret's value is.** Good libraries handle this inside their algorithms. Your responsibility is
the code you write around them. Also avoid error messages that tell the sender which check failed.

### 5.3 Power analysis

The current a chip draws varies slightly with the data it is processing. An attacker who records the power
consumption while the device performs cryptography, over many runs, can apply statistics to those recordings
and recover key bits.

What a beginner team can reasonably do about it:

- Use library implementations that are designed to resist this, where available for your chip.
- Limit how many times an attacker can make the device perform a secret-key operation, for example by adding a
  delay after failed attempts. Fewer measurements means a harder attack.
- Prefer designs in which the device's most valuable operation uses only a public key. There is no secret in a
  signature check for power analysis to find.

### 5.4 Fault injection (glitching)

**Fault injection** means deliberately disturbing the chip for an instant so that it makes a mistake. A
**glitch** is a very brief disturbance, typically a dip in the supply voltage or an extra clock pulse. The
effect is that the processor may skip an instruction or compute a wrong value.

Consider what a single skipped instruction can do here:

```c
if (signature_ok != 1) {
    reject();
}
boot();
```

If the comparison or the branch is skipped at the right moment, unverified firmware boots. The cryptography was
never broken; it was stepped around.

_Analogy:_ flicking the lights off at the exact moment the doorkeeper looks at your pass.
_Where it breaks down:_ the attacker cannot choose precisely what goes wrong. They try many times with slightly
different timing until something useful happens. Defences therefore aim to make success improbable, not
impossible.

### 5.5 Defensive habits against faults

- **Fail by default.** The status variable starts as "failed" and is set to "passed" only by a completed check.
- **Use distinctive values instead of 0 and 1.** A fault often produces zero or all-ones. Constants such as
  `0x3CA5965A` are unlikely to appear by accident.
- **Check more than once**, with something unpredictable in between, so that one well-timed glitch is not
  enough.
- **Count failures and respond.** A device that sees repeated failed verifications can slow down. Stay within
  the rule about not disabling the device permanently.

```c
#define BOOT_PASS 0x3CA5965Au
#define BOOT_FAIL 0xC35A69A5u

void boot_if_verified(void)
{
    volatile uint32_t status = BOOT_FAIL;      /* fail by default */

    status = verify_firmware();                /* returns BOOT_PASS only on full success */

    if (status != BOOT_PASS) { refuse_to_boot(); }
    random_delay();                            /* makes the timing of the second check unpredictable */
    if (status != BOOT_PASS) { refuse_to_boot(); }

    jump_to_firmware();
}
```

`volatile` tells the compiler not to assume the variable keeps its value, which discourages it from removing
the second check as redundant. Compilers are still free to rearrange code, so anyone relying on this pattern
should inspect the compiled output. `refuse_to_boot()` must never return.

These habits raise the cost of an attack. They do not make a design immune, and this guide makes no claim about
how any particular chip behaves under a glitch.

### Self-check 5

1. Why does comparing a secret value with `memcmp` leak information?
2. What does a constant-time comparison do differently?
3. How can a glitch defeat a signature check without breaking the signature algorithm, and name two habits that
   make this harder.

---

## Part 6. The Attack Phase

### 6.1 The rules come first

**Only attack designs that MITRE designates as targets, and only during the Attack Phase.** This is a rule of
the competition and it is also what separates security work from wrongdoing.

**[Past year]** The 2026 rules stated that teams may only attack "the student-designed systems explicitly
designated as targets", that MITRE's own tools and infrastructure are not in scope, that sharing flags between
teams leads to disqualification, and that teams should ask the organisers when unsure whether something is in
scope. **Check the rules** for the 2027 wording, and when in doubt, ask before acting.

Nothing in this guide should be applied to any device or system you do not own or are not explicitly
authorised to test.

### 6.2 A methodical way to analyse a design

Random poking wastes the Attack Phase. Use the same reading method you used on the reference design.

1. **Read their documentation first.** The design document tells you what they intended. Flaws live in the gap
   between what a team intended and what its code does.
2. **Build and run it** exactly as documented, and confirm normal operation before trying anything else.
3. **Draw the diagram.** Parts, messages, and every point where outside data enters.
4. **List the secrets and where each one lives.** Which keys exist, where they are generated, where they are
   stored, and which code can read them.
5. **Take each security requirement in turn** and find the exact lines of code meant to enforce it. If you
   cannot find them, that is your first lead.
6. **Write a hypothesis before testing it:** "I believe X is not checked, because of this line; if so, this
   input should be accepted." Then test that one thing.
7. **Keep a log.** Record what you tried and what happened, including failures. You will analyse many designs
   and will not remember. In 2026 a flag only counted with a written description of the attack, so the log is
   also your evidence.
8. **Prioritise.** Run the quick checks from the list below across all targets before spending days on one.

### 6.3 Common mistakes to look for

These are the weaknesses from Parts 3 to 5, seen from the other side.

| Area             | Mistake                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| Verification     | Nothing is verified at all; only a hash or checksum is used; verified at install but not at boot     |
| Coverage         | Header fields such as length, version or load address are outside the signature                      |
| Order            | Data is written to flash, or acted upon, before it is verified                                       |
| Rollback         | No version check, or the version is not protected by the signature                                   |
| Keys             | Keys in the repository; one key shared by every device; keys readable by the application             |
| Crypto use       | Nonce reuse; encryption without authentication; a home-made scheme; weak random numbers              |
| Memory           | A length from the sender used without a bounds check; arithmetic that can wrap round                 |
| Comparison       | `memcmp` on secret values; different error messages for different failures                           |
| Debug            | Debug access left open; leftover test commands or verbose output                                     |
| Failure handling | An error path that continues instead of stopping; an interrupted update that leaves a bootable image |

### 6.4 How studying attacks improves your own design

- **Review your own design with this table during the Design Phase.** Give one teammate the job of attacker for
  an afternoon, with the source code and the requirements, and fix what they find.
- **Every mistake you find in another team's design is a test for your own.** You cannot change your design
  after Handoff, but the lesson carries into the next year and into real engineering work.
- **Attacking shows why simple designs win.** The designs that hold up are usually those with little code, few
  secrets and one clearly written check for each requirement.

### Self-check 6

1. What is and is not in scope for attack?
2. Why read another team's design document before reading their code?
3. Why write down a hypothesis before testing?

---

## Part 7. Team process

### 7.1 Dividing the work

The work divides naturally into roles. On a small team one person holds several.

| Role                  | Responsible for                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| Build and tools       | The build system, getting firmware onto the board, the automated tests; the first to learn the Handoff process |
| Bootloader firmware   | The C code on the device                                                                                       |
| Host tools            | The programs on the computer that prepare and send firmware                                                    |
| Cryptography and keys | Choosing the library, the key plan, the format of protected firmware                                           |
| Security review       | Threat model, reviewing every change against the requirements, internal attack sessions                        |
| Documentation         | The design document, the README, any poster or presentation                                                    |

Two rules prevent most team failures: at least two people understand every part, and no change is merged
without someone else reading it.

### 7.2 The design document

Write the design document before most of the code, and keep it current. For each security requirement it
should state, in plain sentences:

- what the requirement asks for,
- the mechanism your design uses to meet it,
- which keys or stored values are involved and where they live,
- what happens when the check fails,
- how you tested it.

If you cannot write a clear paragraph for a requirement, the design for that requirement is not finished.
**Check the rules** for the required format, deadlines and any points attached to the document. In 2026,
documents had to be submitted as PDF and a design document was a scored milestone.

### 7.3 Test early and often

Because a design that fails Handoff scores nothing in the Attack Phase, functional testing is not optional.

- **From day one,** keep a test that builds the design from a clean copy of the repository and runs the basic
  operations. Run it after every change.
- **Build from a clean checkout regularly.** In 2026 the organisers built from the repository alone. A design
  that works only on one teammate's laptop will fail.
- **Use the organisers' testing service as soon as it is available** (2026 had an Automated Testing Service).
  Submit early versions; do not save it for the end.
- **Write a negative test for every security requirement:** altered firmware is rejected, firmware with a bad
  signature is rejected, old versions are rejected, over-long messages are rejected. A check that has never
  been seen to fail has not been tested.
- **Test the locked-down build**, with debug access restricted, not only the development build.
- **Freeze features before the end.** The last week is for testing and documentation.

### 7.4 A suggested week-by-week plan

**[2027 assumption]** This plan assumes a competition of roughly thirteen weeks from kickoff to the end, with
Handoff submissions opening about six weeks in, which is how 2026 was scheduled (14 January to 15 April, with
Handoff open from 25 February). Replace these weeks with the real 2027 dates on kickoff day.

| Week    | Focus                                                                                                     | Done when                              |
| ------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1       | Read all the rules. Set up tools. Build and run the reference design.                                     | Every member has built and run it      |
| 2       | Understand the reference design. Diagram, threat model, list of how it fails each security requirement.   | Diagram and list are in the repository |
| 3       | Decide the design. Choose the library, key plan and firmware format. Draft the design document.           | Draft reviewed by the whole team       |
| 4       | Implement verification of firmware on install and on boot. Automated functional tests running.            | Altered firmware is rejected in a test |
| 5       | Implement the remaining requirements (for example confidentiality and version control, if required).      | Each requirement has a negative test   |
| 6       | Input validation review. Debug lock-down. Clean-checkout builds. First submission to the testing service. | Testing service passes                 |
| 7       | Internal attack session using the table in 6.3. Fix findings. Side-channel and fault-injection habits.    | Findings list closed                   |
| 8       | Feature freeze. Final documentation. Submit for Handoff.                                                  | Handoff accepted                       |
| 9 to 12 | Attack Phase. Quick checks across all targets first, then depth. Keep the attack log.                     | —                                      |
| 13      | Final flags, write-ups, poster or presentation if required.                                               | —                                      |

The plan aims to pass Handoff soon after it opens. A design that is simple, correct and early generally does
better than one that is sophisticated and late.

### Self-check 7

1. Why build from a clean checkout of the repository instead of your working folder?
2. What is a negative test, and why does each security requirement need one?
3. Why write the design document before most of the code?

---

## Checklist: the first two weeks after kickoff

Anything here that depends on the rules is something to **look up**, not something this guide can answer.

**Days 1 to 3: read and set up**

- [ ] Every member reads the full 2027 rules on the rules site, not a summary.
- [ ] Complete any registration or participant agreement steps the rules require.
- [ ] Write down the key dates: milestone deadlines, when Handoff opens, when the competition ends.
- [ ] Write down the functional requirements and security requirements in your own words.
- [ ] Note what is in scope for attack, and which libraries, languages and tools are allowed.
- [ ] Identify the 2027 hardware and download its datasheet and reference manual from the manufacturer.
- [ ] Set up a shared private repository and a team channel. Agree that keys never go into the repository.
- [ ] Install the development tools on every member's computer, following the official setup instructions.

**Days 4 to 7: get the reference design working**

- [ ] Every member builds the reference design from a clean checkout.
- [ ] Run it (on the hardware, or an emulator if one is provided) and perform each functional operation.
- [ ] Record every setup problem and its fix in the repository's README.
- [ ] Write a script that builds and runs the basic operations automatically.
- [ ] Assign roles, with a second person for each.

**Days 8 to 11: understand it**

- [ ] Trace one complete update and one complete boot through the reference code, on paper.
- [ ] Draw the diagram of parts, messages and entry points for outside data.
- [ ] For each security requirement, write one sentence on how the reference design fails it.
- [ ] Write the threat model: assets, attacker capabilities for each scenario in the rules.
- [ ] Find out what the chip offers: debug lock options, memory protection, random number generation, any key
      storage features.

**Days 12 to 14: decide**

- [ ] Choose the cryptographic library and confirm the rules allow it. Get one example compiling for the chip.
- [ ] Draft the key plan: which keys exist, where each is created, stored and used.
- [ ] Draft the protected firmware format: what is in the header, what the signature covers.
- [ ] Write the first draft of the design document, one section per security requirement.
- [ ] Submit any early milestone the rules define, and try the organisers' testing service if it is open.
- [ ] Hold a review meeting: can every member explain how each requirement will be met?

---

## Glossary

| Term                        | Plain meaning                                                                                |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| Address                     | The number that identifies one byte's position in memory                                     |
| AES                         | The standard symmetric encryption algorithm                                                  |
| Anti-rollback               | Refusing to install firmware older than what is already installed                            |
| Application                 | The main firmware that runs after the bootloader                                             |
| Asymmetric cryptography     | Cryptography using a private key and a matching public key                                   |
| Attack Phase                | The second phase of eCTF, when teams attack the designs that passed Handoff                  |
| Authenticated encryption    | Encryption that also detects any change to the data                                          |
| Authenticity                | Assurance that data comes from who it claims to                                              |
| Binary / image              | The file of bytes produced from source code and stored in the device                         |
| Bootloader                  | The small program that runs at start-up, installs updates and starts the application         |
| Buffer                      | A block of memory used to hold data temporarily                                              |
| Buffer overflow             | Writing more data into a buffer than it can hold, altering neighbouring memory               |
| Chain of trust              | Each start-up stage verifying the next before running it                                     |
| Clock                       | The steady pulse that sets the pace of a processor                                           |
| Compiler                    | The tool that translates source code into processor instructions                             |
| Confidentiality             | Assurance that outsiders cannot read data                                                    |
| Constant-time               | Taking the same time whatever the secret values are                                          |
| Debug port (JTAG, SWD)      | Pins that let a computer stop a chip, read its memory and load programs                      |
| Design Phase                | The first phase of eCTF, when teams build their design                                       |
| Digest                      | The fixed-size output of a hash function                                                     |
| Digital signature           | A value, made with a private key, proving who produced data and that it is unchanged         |
| Embedded system             | A computer built into a device to do a specific job                                          |
| Fail closed                 | Refusing to proceed whenever a check fails or something unexpected happens                   |
| Fault injection / glitching | Briefly disturbing a chip so that it makes a mistake                                         |
| Firmware                    | The program stored in a device                                                               |
| Flag                        | A secret string that proves an achievement and is exchanged for points                       |
| Flash                       | Memory that keeps its contents without power; where firmware is stored                       |
| Flashing                    | Writing a firmware image into a device                                                       |
| Functional requirement      | Something the system must do                                                                 |
| Handoff                     | Submitting the finished design to the organisers and passing their tests                     |
| Hash function               | A function that turns any data into a short fingerprint                                      |
| Header                      | A small block of information placed in front of a firmware image                             |
| Integer overflow            | A number exceeding its maximum and wrapping round to a small value                           |
| Integrity                   | Assurance that data has not been changed                                                     |
| Key                         | The secret (or public) value that controls a cryptographic operation                         |
| MAC                         | A message authentication code: an integrity and authenticity check using a shared secret key |
| Microcontroller (MCU)       | A single chip containing a processor, memory and input/output connections                    |
| Nonce                       | A number that must be used only once with a given key                                        |
| Pin                         | One of the electrical connections of a chip                                                  |
| Pointer                     | A variable in C that holds a memory address                                                  |
| Power analysis              | Recovering secrets from measurements of a chip's power consumption                           |
| Private key                 | The secret half of a key pair, used to sign                                                  |
| Public key                  | The shareable half of a key pair, used to verify                                             |
| RAM                         | Fast working memory that is lost when power is removed                                       |
| Reference design            | MITRE's working example, which meets the functional requirements with no attempt at security |
| Return address              | The stored location a function goes back to when it finishes                                 |
| Rollback attack             | Reinstalling an older, validly signed version to bring back an old flaw                      |
| ROM                         | Memory fixed at manufacture that cannot be changed                                           |
| Root of trust               | The first component in the chain of trust, which nothing else verifies                       |
| Secure boot                 | Verifying firmware before running it                                                         |
| Security requirement        | Something an attacker must not be able to achieve                                            |
| Side channel                | Information leaking through timing, power use or similar behaviour                           |
| Stack                       | The area of RAM holding local variables and return addresses                                 |
| Symmetric cryptography      | Cryptography where the same key is used on both sides                                        |
| Threat model                | A written statement of what is protected, from whom, and what they can do                    |
| UART / serial port          | A simple link that sends data one bit at a time                                              |
| UAV                         | Unmanned aerial vehicle; a drone                                                             |
| Vetted library              | A widely used library that has been examined by specialists                                  |
| Voltage                     | Electrical "pressure"; chips read low and high voltages as 0 and 1                           |

---

## Answers to the self-check questions

**Part 1**

1. Nothing. In 2026, Handoff tested only that the design met the functional requirements; the rules said it did
   not test security requirements. Check whether the same holds in 2027, and test security yourselves either
   way.
2. It shows exactly what the functional requirements mean, it gives you a baseline for your tests, and reading
   it against the security requirements produces your list of what to fix.
3. Those are 2026 values. The approach (defence earns points over time, so be early and solid) is reasonable,
   but the numbers and deadlines must come from the 2027 rules.

**Part 2**

1. Flash keeps its contents without power and holds the firmware. RAM is working memory that is lost when power
   is removed.
2. Installing updates, and deciding whether to run the firmware in flash and then starting it.
3. Any two of: it runs first and chooses everything that runs after it; it handles data from outside; it holds
   or uses the keys; a flaw in it is hard to fix by update.

**Part 3**

1. Anyone can compute a hash. An attacker who changes the firmware also replaces the stored digest with the
   digest of their version.
2. With a signature the device stores only a public key, so extracting it does not help an attacker forge
   firmware. With a MAC the device stores the same secret that creates valid tags.
3. Detection of any change. Decryption fails instead of returning altered data.

**Part 4**

1. The attacker can change the length. Depending on the code, that can make the bootloader verify one range of
   bytes and run another, or copy more data than the destination holds.
2. The old version was genuinely signed, so its signature is valid. The defence is a signed version number
   compared with a stored minimum that cannot be lowered, updated only after full verification.
3. `offset + len` can exceed the largest value the type holds and wrap round to a small number, so an
   out-of-range request passes the check.

**Part 5**

1. `memcmp` stops at the first differing byte, so its running time shows how many leading bytes were correct.
   An attacker can then guess the value one byte at a time.
2. It examines every byte and combines the differences, with no early exit, so the time is the same wherever
   the inputs differ.
3. By making the processor skip or miscompute the instruction that acts on the result, so that boot proceeds
   although verification failed. Any two of: fail by default, distinctive constants instead of 0 and 1, repeated
   checks with an unpredictable delay, counting failures and slowing down.

**Part 6**

1. In scope: only the student designs that MITRE designates as targets, during the Attack Phase. Out of scope:
   everything else, including MITRE's tools and infrastructure. The 2027 rules give the exact wording; ask the
   organisers if unsure.
2. It states what they meant to build. Flaws are found where the code does something different from the stated
   intention, and the document tells you where to look.
3. It forces you to understand the code before acting, keeps each test focused on one question, and leaves a
   record you can turn into the attack description.

**Part 7**

1. The organisers build from the repository. A clean checkout reveals files, settings or tools that exist only
   on your own computer.
2. A test that supplies bad input and passes only if the design rejects it. Without one, you have never seen
   the security check do its job.
3. Writing how each requirement is met exposes gaps while they are cheap to fix, and gives the whole team one
   shared description to build and review against.

---

## Main changes from the original, and why

The original document is the Mitre Prep Tool course and its README: a general embedded-systems course in twelve
sections, from basic electronics through ESP32 development to security, with an eCTF preparation track. That
file is unchanged; this guide is a separate document.

| Change                                                                                                                                                                                                                                                                     | Why                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Reorganised twelve course sections into seven parts in the order orientation, foundations, cryptography, defence, physical threats, attack, team process                                                                                                                   | The goal is now competition readiness for one challenge, not a general curriculum                                   |
| Refocused every example on a bootloader for a UAV                                                                                                                                                                                                                          | That is the stated 2027 challenge                                                                                   |
| Removed installation and executable instructions, app navigation, progress tracking and developer notes                                                                                                                                                                    | They describe the software tool, not the competition                                                                |
| Removed most of Electronics, ESP32 Development, Communication Protocols, Real-Time Systems and the capstones; kept only voltage, pins, clock, serial and debug ports                                                                                                       | A beginner needs very little electronics for this task, and ESP32 details would be mistaken for 2027 hardware facts |
| Kept and adapted: the boot sequence, bootloaders, secure boot, key storage, anti-rollback, constant-time comparison, fault-injection defences, bounds and overflow checks, input validation, threat modelling, the reference-design reading method and readiness practices | These apply directly to a secure bootloader                                                                         |
| Added explanations of C pointers, buffers, the stack and integer overflow at the point of first use, with an analogy and its limits for each main idea                                                                                                                     | The audience has basic programming but no C or hardware background                                                  |
| Added an orientation on phases, Handoff and scoring, using the 2026 rules as a labelled past-year example                                                                                                                                                                  | Beginners need to know how the competition runs before the technical material                                       |
| Added labels for 2027 assumptions and past-year facts, and "check the rules" markers                                                                                                                                                                                       | The 2027 rules are not yet published, and nothing about them should be presented as fact                            |
| Kept attack material at the level of method and common mistakes, with the scope rule stated first                                                                                                                                                                          | The guide is for learning to build well and to compete within the rules                                             |
| Added self-check questions with answers, a glossary, a first-two-weeks checklist and a week-by-week plan                                                                                                                                                                   | Requested study aids                                                                                                |
| Kept the original's honesty statement about hardware                                                                                                                                                                                                                       | Nothing was tested on physical hardware, and the 2027 hardware is unknown                                           |

## Sources

- MITRE eCTF home page: <https://ectf.mitre.org> (could not be loaded automatically while writing this guide;
  visit it directly).
- eCTF rules site: <https://rules.ectf.mitre.org>. Past-year statements in this guide come from the 2026 pages
  on competition structure, scoring, Handoff, flags and rules, read in December 2026.
- Public reference designs from past bootloader years:
  <https://github.com/mitre-cyber-academy/2017-ectf-insecure-example> and
  <https://github.com/mitre-cyber-academy/2022-ectf-insecure-example>.
- Further sourced facts about past years are in `docs/FACTS.md` in this repository.
