import { C, code, SCOPE } from './util.ts';
import { DRV_VULN, DRV_FIXED } from './driver-src.ts';
import type { Lesson } from '../../../core/types.ts';

const NODE_AUDIT = C`
# Device nodes that every user may open for writing
find /dev \( -type c -o -type b \) -perm -0002 -ls

# Driver attributes under sysfs that any user may write
find /sys -type f -perm -0002 2>/dev/null

# Is the kernel's debug filesystem mounted on this image?
grep debugfs /proc/mounts

# Which kernel is running, which modules are loaded, and is the kernel "tainted"
# (a non-zero value can indicate out-of-tree or unsigned modules, among other things)?
uname -r
lsmod
cat /proc/sys/kernel/tainted
`;

const UDEV_RULE = C`
# /etc/udev/rules.d/60-acme-sensor.rules
KERNEL=="acme_sensor", OWNER="root", GROUP="sensor", MODE="0660"

# Equivalent line for BusyBox mdev, in /etc/mdev.conf:
# acme_sensor root:sensor 660
`;

export default {
  id: 'def-b-kernel-privesc',
  title: 'Kernel, drivers and privilege escalation prevention',
  minutes: 60,
  summary:
    "Every isolation mechanism is enforced by kernel code, so a flaw in the kernel or a driver defeats all of them at once. You'll see where driver vulnerabilities come from, the general shape of privilege escalation and the control that answers each form, and how to keep a kernel patched for the life of a product.",
  skills: ['def-b-driver-review', 'def-b-privesc-map', 'def-b-kernel-maintenance'],
  blocks: [
    `## Why kernel and driver flaws defeat every other control

In the previous lesson you contained a compromised service with separate users, capabilities, system-call filters and a verified root filesystem. The adversary's next move is to get out of that container. **Privilege escalation** is the step from a low-privileged foothold on a device to a more privileged identity, up to root or the kernel.

Here's the weak point. Every one of those controls is enforced by kernel code. So a flaw in the kernel, or in any driver, defeats all of them at once.

This lesson covers three things: where driver vulnerabilities come from, the forms escalation takes and the control for each, and how to keep a kernel patched over a product's life.

Our example is the hardened gateway from the previous lesson. The web interface runs as its own user with one capability and a system-call filter. The root filesystem is verified. The sensor daemon, \`sensord\`, runs as user \`sensor\` and talks to the field sensors through \`/dev/acme_sensor\`. That's a character device provided by a kernel module, which the sensor vendor supplied as source code with the evaluation kit.

Now picture a shell running as an unprivileged user on this gateway. That's the position an adversary holds after a defect in one of the services. From there, they can reach a root shell and load code into the kernel through an ioctl on the vendor driver.

The path doesn't touch the web interface, a password or the filesystem. And every control from the previous lesson keeps working as designed while it happens.

## Why the kernel is the highest-value target

Think about where the protections from the last lesson live. User identities, file permissions, capabilities, namespaces, seccomp filters, mandatory access control and dm-verity are all *implemented by kernel code*. They're data structures in kernel memory and checks in kernel functions.

So code that can write kernel memory can change its own process's user ID to 0, clear a filter, or switch enforcement off. And code that can run in kernel mode never meets the checks at all.

That's why the kernel is described as the device's **trusted computing base**: the part whose correctness everything else assumes.

Three properties make this boundary harder to defend than the others in this section:

- **There is no boundary inside it.** Linux is a monolithic kernel: the scheduler, the network stack, every filesystem and every driver share one address space and one privilege level. It's the single-address-space problem from the RTOS isolation lesson, at the top of the system. A defect in the least important driver is a defect in the kernel.
- **Its interface is very wide.** Every system call, every file under \`/proc\` and \`/sys\`, every device node, every network packet and every USB descriptor is parsed by kernel code. The system-call filters of the previous lesson exist to narrow this for each service.
- **Driver code is the least reviewed part.** The core kernel is read by many people. A driver for one vendor's sensor is read by few, exercised only on that hardware, and may never have been submitted for review at all.

The same reasoning applies on a microcontroller. Privileged drivers and SVC handlers are that system's kernel, and a flaw in one bypasses every MPU region. This lesson uses Linux terms, but the review technique carries over unchanged.

## Where driver vulnerabilities come from

A driver sits between two things it must not trust. One is the user-space caller above it. The other, more often than designers assume, is the hardware below it. Driver vulnerabilities keep coming from the same seven places, so let's go through them.

**1. Unchecked lengths, counts and indices in request handlers.** A driver exposes operations through \`read\`, \`write\` and [[ioctl]] handlers. An ioctl receives a command number and one argument. The argument is usually the address of a structure in the caller's memory, and its fields say what to do: which slot, how many bytes, at what offset.

Suppose the handler uses one of those fields as an array index or a copy length without bounding it. Then the caller reads or writes kernel memory beside the intended object. These are the defects of *Memory-safety defects: buffer overflows* and *Integer overflows and length handling*, with one difference: the memory being corrupted belongs to the kernel.

**2. User pointers used directly.** The argument is an address chosen by the caller. The kernel must move data across the boundary only with the dedicated copy helpers (\`copy_from_user()\` and \`copy_to_user()\` in Linux), which check that the address range is in user space and handle faults.

What if a handler dereferences the pointer itself? It can be handed a *kernel* address, and it will read or write that address with kernel privilege. That's the [[Confused deputy]] again. Note also that the helpers return the number of bytes they could not copy. A handler that ignores that result carries on with uninitialised data.

**3. Fetching the same user data twice.** The handler reads a length from the caller's structure, validates it, and later reads the structure again to use it. Between the two reads, another thread of the calling process changes the value. So the check passed on one value and the copy runs with another.

This is a time-of-check to time-of-use defect (CWE-367), often called a **double fetch**. You avoid it by copying the request into kernel memory once and never looking at the caller's copy again.

**4. Races inside the driver.** Two processes, or a process and an interrupt handler, enter the driver at once. Without the locking you studied in *Race conditions and critical sections*, one path frees or resizes a buffer while another is using it. In the kernel a use-after-free is more than a crash. Freed memory is reused for other kernel objects, so a stale pointer becomes a way to modify them.

**5. Interfaces exposed more widely than intended.** The driver may be correct and still dangerous if the wrong callers can reach it. That happens in four ways:

- a [[Device node]] created with mode 0666, so every process on the system can open it and issue every command (CWE-732, CWE-782);
- privileged operations (raw register access, firmware loading, factory calibration) that check nothing about the caller;
- attributes under \`/sys\` that any user may write, each of which is a small parser in kernel mode;
- entries in the debug filesystem, intended for the driver's developers, that expose register dumps, memory peeks or test hooks, on an image where that filesystem is still built and mounted.

**6. Trusting the device.** Lengths and counts reported by a USB device, a removable card or a bus peripheral are input too. An adversary with physical access can present a device that lies (the USB lessons in Protocols).

**7. Vendor drivers that never reach upstream.** A driver submitted to the mainline kernel is reviewed by subsystem maintainers, built by automated test systems, fuzzed, and fixed when kernel interfaces change. A driver that lives only in a vendor's download archive gets none of that.

Such a driver was written to make an evaluation board work, and it often contains debugging commands. It's also tied to one kernel version, which becomes a maintenance problem we'll come back to at the end of this lesson.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Validating in the user-space library',
      md: `The vendor ships a library, \`libacme\`, whose functions build the ioctl requests and "always pass valid values", and the driver trusts them.

But an adversary doesn't use the library. They open the node and call \`ioctl()\` with whatever bytes they like.

This is the same error as checking system-call arguments in the unprivileged wrapper in the RTOS isolation lesson. Validation only counts on the privileged side of the boundary. So when you review a driver, read the handler as if every field were chosen by someone hostile, and ignore what the documented callers do.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A handler fetches its request with `memcpy(&req, (const void *)arg, sizeof req)` in place of `copy_from_user()`. An unprivileged caller passes the address of a kernel variable as `arg`. What happens?',
          kind: 'code',
          choices: [
            {
              t: 'The driver reads kernel memory with kernel privilege',
              ok: true,
              why: 'The copy runs in kernel mode, where kernel memory is accessible, so it reads the variable into `req` and acts on it. Checking that the range lies in user space is exactly what the dedicated helper adds.',
            },
            {
              t: 'The MMU faults, because the address was supplied by user code',
              why: 'The MMU checks the mode of the code making the access, which here is the kernel. Where the number came from plays no part in that check.',
            },
            {
              t: '`memcpy` refuses addresses outside the calling process',
              why: '`memcpy` copies from whatever address it is given. It knows nothing about processes or about which side of the boundary an address is on.',
            },
            {
              t: 'Nothing, because a caller cannot know any kernel address',
              why: 'Hiding kernel addresses makes them harder to find, but it is a separate layer and not a guarantee. The handler has to be correct even when the caller knows the address.',
            },
          ],
        },
      ],
    },
    `## What exposure looks like on a running system

Before you read any driver source, look at what the image exposes. That tells you which drivers an unprivileged process can reach at all. ${SCOPE}`,
    code(NODE_AUDIT, 'reviewed', {
      lang: 'sh',
      caption:
        'These commands find driver attack surface on a Linux image you own. They were written against the standard man pages and kernel documentation and have not been run on a target here.',
      explain: [
        {
          lines: '2',
          md: 'A few nodes are world-writable by design (`/dev/null`, `/dev/zero`, the random-number devices, terminal multiplexers). Anything else in this list is a driver that every process can talk to. Pay particular attention to vendor-specific names.',
        },
        {
          lines: '5',
          md: 'Each sysfs attribute is a kernel function that parses the text written to it. World-writable ones are rare in mainline drivers and more common in vendor code.',
        },
        {
          lines: '8',
          md: 'If this prints a line, developer-only interfaces are available on the image. A release kernel should normally be built without the debug filesystem.',
        },
        {
          lines: '12-14',
          md: 'The kernel version tells you which maintained series you are on, and the module list names the drivers to review. The taint value is a quick sign that code from outside the kernel tree is loaded. The kernel documentation explains each bit.',
        },
      ],
    }),
    `Suppose the audit turns up a world-writable node. Where does its permission come from? It's decided when the node is created, at every boot, by the kernel's default for that driver and then by the rules of the device manager. So the device manager's rules are where you fix it.`,
    code(UDEV_RULE, 'reviewed', {
      lang: 'sh',
      caption:
        'This rule restricts a device node to one group. It was written against the udev and BusyBox mdev documentation and has not been run here. Only `sensord` should be a member of the group `sensor`.',
      explain: [
        {
          lines: '2',
          md: 'When the kernel announces the device, the node is created owned by root, group `sensor`, readable and writable by owner and group only. A process in any other group gets "permission denied" from `open()`, so it never reaches the driver\'s handlers.',
        },
      ],
    }),
    {
      t: 'check',
      questions: [
        {
          q: 'A colleague\'s version of this rule sets `MODE="0600"` in place of `"0660"`, with owner root and group `sensor` as before. `sensord` runs as user `sensor`. What do you see on the test unit after the next boot?',
          kind: 'concept',
          choices: [
            {
              t: '`sensord` gets "permission denied" and readings stop',
              ok: true,
              why: 'Mode 0600 gives read and write to the owner, root, and nothing to the group. So `sensord` is refused at `open()` like every other non-root process, and the product stops measuring.',
            },
            {
              t: 'Nothing changes, because the rule applies only when the module is first installed',
              why: 'The node is created at every boot, and the device manager applies its rules each time. The new mode takes effect at the next boot.',
            },
            {
              t: '`sensord` still opens it, because the rule names group `sensor`',
              why: 'Naming the group sets who owns the node. With mode 0600 the group permission bits are all clear, so membership grants nothing.',
            },
            {
              t: 'Every user can open it, because 0600 places no limit on the group',
              why: 'The mode grants access to the owner alone. The group and everyone else get no permissions at all.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Tightening the sensor node without stopping the product',
      problem: `On your own test gateway, the device-node audit prints \`/dev/acme_sensor\` with mode **0666**. \`sensord\` runs as user \`sensor\` (as set up in the previous lesson). Change the node to **0660**, owner root, group \`sensor\`, and roll the change out so that readings never stop on a unit in service.`,
      steps: [
        {
          ask: 'Who legitimately opens the node today?',
          md: "Before you take access away, list who uses it: from the design and from each service's configuration, only `sensord`. If any other service, script or factory tool opens it, it must either join the group or stop using the node, decided before the change and not discovered after it.",
        },
        {
          ask: 'What has to be in the image for the new mode to work?',
          md: "Two things that ship together: the group `sensor` with `sensord`'s user in it, and the device-manager rule above (or the mdev line on a BusyBox image). Shipping the rule without the group membership would lock `sensord` out.",
        },
        {
          ask: 'What do you check on the test unit, and why after a reboot?',
          md: 'The mode is applied when the node is created, at every boot, so reboot and then check: `ls -l /dev/acme_sensor` shows `crw-rw----` with group `sensor`; readings still arrive; and opening the node as another service user (for example `webui`) fails with "permission denied". Rerun the node audit and confirm the node is gone from the world-writable list.',
        },
        {
          ask: 'How does it reach the field, and what is the way back?',
          md: 'In a release image through the A/B update scheme, to a few of your own units first. If readings stop, the previous slot still has the old rule, and the fix (a missing group member, usually) goes into the next image.',
        },
      ],
      takeaway:
        'Removing access is safe once you have listed every legitimate user, shipped their group membership with the rule, and checked after a reboot that the right process still works and the wrong ones are refused.',
    },
    `That one rule stops the unprivileged shell in the gateway example at the first step, because the shell isn't in the group.

It's still only half of the defence. \`sensord\` itself can reach the driver, and \`sensord\` parses data from field devices. So the driver has to be correct for callers that *are* allowed to open it.

## Authentication and authorisation on a device

Every interface has to answer two separate questions.

- **[[Authentication]]:** who or what is making this request? (Covered in *Authentication weaknesses and bypasses*.)
- **Authorisation:** is that identity allowed to perform *this* operation on *this* object?

Embedded products usually fail the second. They authenticate, then treat every authenticated party as all-powerful. Compare how the two questions are answered on the kinds of interface a device has:

| Interface | Authentication | Authorisation | Typical failure |
|---|---|---|---|
| **Local console** (UART, on-device keypad) | A login with a per-device credential, or possession of a physical token | Roles: an installer may set network parameters; only a service role may read logs or start an update | One shared account that drops into a root shell |
| **Network service** (web interface, SSH) | A user credential or key; mutual authentication for machine clients | Each request is checked on the server against the user's role | The user interface hides the buttons, but the request handler behind them checks only "is logged in" |
| **Management API** (cloud commands, a local control socket between processes) | A token or certificate identifying the calling service or operator | The token's scope is checked against the operation and the target device | Any valid token may perform any operation; a local control socket with mode 0666 obeys every process on the device |
| **Kernel driver** (device node, ioctl) | Done by the kernel: the caller's user ID and capabilities are known and cannot be forged from user space | Node permissions decide who may open it; the handler checks a capability before privileged commands | Mode 0666 and no checks in the handler |

Notice where the checks in the table sit. Authorisation must be enforced where the action is performed, by the component that holds the privilege. A check in a client, a web page or a library is a convenience for honest users.

[[Least privilege]] is the design rule behind all of this: each identity, human or program, receives the smallest set of operations its function needs. Its value is easiest to see from the adversary's side, which is where the next section takes us.

## The shape of privilege escalation

[[Privilege escalation]] always has the same two ingredients:

1. a **foothold**: the ability to run code or issue requests as some low-privileged identity (a confined service that was compromised, a guest account, a technician login);
2. a **flaw in something more privileged that the foothold can reach**: a program, a file, a device or the kernel itself that acts with higher authority and can be influenced from below.

The foothold on its own is contained by the measures of the previous lesson. The escalation happens through the second ingredient, so that's where you aim prevention. At mechanism level, these are the common forms:

| What the foothold can reach | Why it leads upward | Control | How to verify |
|---|---|---|---|
| A **[[Setuid program]]** owned by root, or a program with file capabilities | It runs with root's identity but takes arguments, environment variables and files from the caller. Any defect in handling them executes as root | Remove every one the product does not need; mount data partitions \`nosuid\`; set no-new-privileges on services so that executing such a program grants nothing | The set-user-ID search from the previous lesson returns only an approved list |
| A **script, binary, library or configuration file that root runs or reads, writable from below** | Root executes or obeys content the adversary wrote: a start-up script on a writable partition, a scheduled job, a search path containing a writable directory, a configuration value passed to a shell | Correct ownership and permissions; code only on the verified, read-only root; writable partitions \`noexec\`; privileged programs validate configuration and never pass it to a shell | Search for files and directories writable by non-root users on every path that root executes from; review each privileged service's inputs |
| A **privileged service that accepts requests** over a local socket or message bus | The service performs privileged operations on request and does not check which caller asked, or checks loosely | Authenticate the peer (the kernel can report the peer's user ID on a local socket); authorise per operation; narrow the socket's permissions | From each unprivileged user, attempt each operation and expect refusal |
| An **over-permissive device node or kernel interface** | Raw storage, physical memory, a bus controller or a vendor driver's commands are reachable. Some give direct control of the system; others expose driver defects | Node permissions and groups through device-manager rules; private device views for services; build the kernel without raw-memory and debug interfaces | The device-node audit above; attempt to open each node as each service user |
| A **kernel or driver defect** reachable through a permitted interface | Memory corruption or a missing check inside the kernel gives kernel-level control from an unprivileged process | Fewer reachable interfaces (system-call filters, minimal kernel configuration, no unused drivers), kernel self-protection options, and above all timely patching | Review and fuzz your own drivers; track fixes for the kernel series you ship |

None of these needs a new idea. Each one is a trust boundary where data from a less trusted party is used by a more trusted one without sufficient checking.

The rows are ordered roughly by how much skill they demand of the adversary. The first four are configuration errors that an audit finds mechanically.`,
    {
      t: 'predict',
      q: 'An adversary controls the process `sensord` (user `sensor`). The image has: a verified read-only root; `/data` mounted `rw,noexec,nosuid`; no set-user-ID programs; and a root-owned maintenance service that, once an hour, runs the interpreter `/bin/sh /data/hooks/rotate.sh` if that file exists. The directory `/data/hooks` is writable by group `sensor`. Does the `noexec` option on `/data` prevent escalation to root?',
      choices: [
        {
          t: 'No: the shell is executed from the root filesystem, and the script is only read',
          ok: true,
          why: "The option stops the kernel from executing a file on that filesystem directly. But here the program being executed is `/bin/sh`. It opens the script as data and carries out its lines with root's identity.",
        },
        {
          t: 'Yes, because a file on a `noexec` filesystem cannot influence any process in any way',
          why: 'The option concerns one operation, which is executing the file as a program. Reading the file is unaffected, and what a reader does with the contents is up to the reader.',
        },
        {
          t: 'Yes, because the verified root filesystem guarantees that root only ever runs verified code',
          why: "The interpreter is verified, but its input is not. When a verified program obeys unverified instructions, those instructions get the program's privileges.",
        },
        {
          t: 'No: `sensor` can simply remount `/data` without the option and then run a binary from it',
          why: 'Changing mount options requires privileges that the `sensor` user lacks. And the escalation here needs no such step.',
        },
      ],
      reveal:
        'This is the second row of the table: something root runs, writable from below. Mount options are a useful layer, but the defect here is the design of the maintenance service, which executes content from a location that a less privileged identity controls. The fix is to keep hooks on the verified root, or not to have hooks.',
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'How much of the driver should be in the kernel?',
      md: `When you control the driver's design, the strongest measure is to have less of it in kernel mode. Linux provides generic user-space interfaces for several buses (I2C, SPI, USB, GPIO). With these, a confined, unprivileged daemon implements the device's protocol, and the kernel contributes only the reviewed, upstream bus driver. A defect in the protocol code is then a defect in one process.

The costs are latency (each transfer crosses the system-call boundary), the loss of interrupt-level timing, and the fact that access to a whole bus is itself a privilege to restrict.

So choose a kernel driver when timing or interrupt handling requires it. Then keep it small, submit it upstream if you can, and remove every debugging command. Choose user space when the device is slow and its protocol is complex, because that's where parsing bugs accumulate.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A root-owned network daemon listens on a local socket with mode 0666 and rewrites the network configuration for any client that asks. The web interface uses this legitimately. Which change closes the escalation path and keeps the web interface working?',
          kind: 'security',
          choices: [
            {
              t: "Check the peer's user ID and authorise each operation",
              ok: true,
              why: 'The kernel can report the user ID of the process at the other end of a local socket. The daemon can then allow `webui` the operations it needs and refuse everyone else, enforced where the privilege is held.',
            },
            {
              t: 'Move the socket to a path that is not documented anywhere',
              why: 'Any process can list directories and find it, and mode 0666 still lets every process connect. Hiding the path does not decide who is allowed.',
            },
            {
              t: 'Change the socket to mode 0600, owned by root',
              why: 'That does close the path, but the web interface runs as its own user and is now refused too. The product loses a function it needs.',
            },
            {
              t: "Add the check to the web interface's own request handler",
              why: 'A check in the client binds only honest clients. Compromised code connects to the socket directly and never runs that handler.',
            },
          ],
        },
      ],
    },
    `## Code reading: a driver-style handler

Now let's put the seven origins to work on real code. The handler below is a host-buildable model of the vendor driver in the gateway example. It keeps the shape of a real ioctl handler, and it replaces the kernel's facilities with plain C so that you can compile it:

- \`user_copy_in()\` and \`user_copy_out()\` stand in for the kernel's copy helpers;
- \`struct caller\` stands in for the credentials the kernel knows about the calling process.

The device node is created with mode 0666.

The file compiles without warnings under \`gcc -Wall -Wextra -std=c11\`, and it behaves correctly for the requests the vendor's library sends. Your job in the exercise is to read it as an adversary would.`,
    {
      t: 'exercise',
      prompt: `Find every missing validation or authorisation check in \`sensor_ioctl()\`. For each, state which field or command is involved, what a hostile caller could make the driver read or write (use the layout of \`struct sensor_dev\`), and the check that closes it. There are at least four distinct findings.`,
      code: DRV_VULN,
      hints: [
        'Start with `CMD_SET_CAL`. Which fields of `req` does the caller choose, and where is each one used as an index or a loop bound?',
        'Look at the layout of `struct sensor_dev`. What is stored immediately after `cal[]`? What would writing to `cal[16]` change?',
        'In `CMD_GET_LOG`, `len` is a signed type and is tested only against an upper limit. What does the cast to `size_t` do to a negative value? What lies after `log[]`?',
        'The parameter `who` is discarded on the first line. Which commands should not be available to every process that can open the node?',
        'Last, check the copy helpers. What do they return, and what happens here if a copy fails?',
      ],
      solution: `There are five findings. Let's take them in the order the hints led you to them.

**1. \`CMD_SET_CAL\`: unchecked index and count (CWE-129, CWE-787).** \`req.first\` and \`req.count\` come from the caller and are used directly. Try \`first = 16, count = 1\`. The loop writes \`d->cal[16]\`, which is past the end of the table. In this layout it lands on \`factory_mode\`, so a calibration request turns on the factory mode without ever sending the factory command.

Larger values walk on through \`log\` and \`link_key\`, and out of the structure into whatever kernel memory follows. A \`count\` above 16 also reads past \`req.value[]\` on the handler's stack. *Check:* \`first < CAL_SLOTS\` and \`count <= CAL_SLOTS - first\`, written with the subtraction so that the sum cannot wrap.

**2. \`CMD_GET_LOG\`: signed length (CWE-195, CWE-125).** \`len = -1\` is not greater than 64, so it passes the test. When it's converted to \`size_t\` it becomes the largest possible value. The copy then runs from \`log\` through \`link_key\` and far beyond, delivering kernel memory to the caller. Even small over-reads matter here: 80 bytes would return the whole link key. *Check:* make the length unsigned and reject anything outside 1 to \`LOG_SIZE\`.

**3. No authorisation (CWE-862, CWE-782).** \`who\` is ignored. So any process that can open the node may rewrite calibration, which falsifies every measurement the product reports, and may enable factory mode. With the node at mode 0666, that's every process on the device. *Check:* calibration requires an administrative caller (in Linux, a capability check in the handler), and node permissions restrict who can call at all.

**4. A factory command in a release driver (CWE-489).** \`CMD_FACTORY_MODE\` unlocks raw register access. It's a back door in the sense of the *Authentication weaknesses and bypasses* lesson. *Fix:* compile it out of release builds. If manufacturing needs it, it belongs in a separate factory image.

**5. Copy results ignored.** If \`user_copy_in()\` fails, \`req\` and \`len\` hold whatever was on the stack, and the handler acts on it. *Check:* test every copy and return an error.

Is finding 1 real, or only theoretical? When this file was built on the host for this lesson and called with \`first = 16, count = 1, value[0] = 1\`, \`factory_mode\` read back as 1 afterwards. That write is undefined behaviour, so the outcome depends on compiler and layout. But it shows that the path in finding 1 is real and needs no memory-corruption skill at all.

Note also that a sanitizer build would not flag it. The write stays inside one structure, which is the case described in the buffer-overflow lesson.

The fixed handler is shown and explained below.`,
    },
    {
      t: 'figure',
      caption:
        'The fields of `struct sensor_dev` in order, with the byte offsets a typical compiler gives them (the C standard does not fix them; widths are not to scale). It shows where findings 1 and 2 land, and the two checks in the fixed handler that keep each request inside its own field.',
      svg: `<svg viewBox="0 0 700 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="defb-l3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <text x="20" y="26" fill="currentColor">struct sensor_dev, field by field</text>
  <text x="260" y="62" text-anchor="middle" fill="currentColor">SET_CAL with first = 16 writes cal[16]: here</text>
  <line x1="260" y1="70" x2="260" y2="106" stroke="var(--bad)" stroke-width="2" marker-end="url(#defb-l3-arrow)"/>
  <rect x="20" y="110" width="180" height="50" fill="var(--surface)" stroke="currentColor"/>
  <text x="110" y="132" text-anchor="middle" fill="currentColor">cal[0..15]</text>
  <text x="110" y="151" text-anchor="middle" fill="var(--muted)" font-size="13">32 bytes</text>
  <rect x="200" y="110" width="120" height="50" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="260" y="132" text-anchor="middle" fill="currentColor">factory_mode</text>
  <text x="260" y="151" text-anchor="middle" fill="currentColor" font-size="13">1 byte</text>
  <rect x="320" y="110" width="210" height="50" fill="var(--surface)" stroke="currentColor"/>
  <text x="425" y="132" text-anchor="middle" fill="currentColor">log[0..63]</text>
  <text x="425" y="151" text-anchor="middle" fill="var(--muted)" font-size="13">64 bytes</text>
  <rect x="530" y="110" width="150" height="50" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="605" y="132" text-anchor="middle" fill="currentColor">link_key[0..15]</text>
  <text x="605" y="151" text-anchor="middle" fill="currentColor" font-size="13">16 bytes</text>
  <text x="20" y="180" fill="var(--muted)" font-size="13">0</text>
  <text x="200" y="180" text-anchor="middle" fill="var(--muted)" font-size="13">32</text>
  <text x="320" y="180" text-anchor="middle" fill="var(--muted)" font-size="13">33</text>
  <text x="530" y="180" text-anchor="middle" fill="var(--muted)" font-size="13">97</text>
  <text x="680" y="180" text-anchor="end" fill="var(--muted)" font-size="13">113</text>
  <path d="M320 192 V200 H680 V192" fill="none" stroke="var(--bad)" stroke-width="2"/>
  <text x="490" y="222" text-anchor="middle" fill="currentColor">GET_LOG, len = 80: log and all of link_key</text>
  <line x1="20" y1="240" x2="680" y2="240" stroke="var(--line)"/>
  <text x="20" y="262" fill="currentColor">fixed: first &lt; 16 and count &lt;= 16 - first, so writes stay in cal[ ]</text>
  <text x="20" y="286" fill="currentColor">fixed: 1 &lt;= len &lt;= 64, so reads stay in log[ ]</text>
</svg>`,
    },
    `### The fixed handler

Compare your corrections with this version.`,
    code(DRV_FIXED, 'host-tested', {
      caption:
        "This is the handler with validation and authorisation added. It was compiled with gcc -Wall -Wextra -std=c11 and run on the host with boundary and hostile requests (index 15 and 16, counts of 0, 16, 17 and 0xFFFFFFFF, lengths of 0, 64, 65 and 0xFFFFFFFF, an unprivileged caller, an unknown command), also under -fsanitize=address,undefined. It is a model: a real Linux driver uses the kernel's own copy helpers, capability checks and locking.",
      explain: [
        {
          lines: '15',
          md: 'The length field is now unsigned. The structure has the same size and layout as before, so existing callers are unaffected, but a negative length can no longer be expressed.',
        },
        {
          lines: '31',
          md: "The request is copied into kernel-side storage once. Every later line uses `req`, and the caller's memory is never read again. So the values checked are the values used.",
        },
        {
          lines: '33-35',
          md: "Authorisation comes first, before any of the caller's data is even fetched. In a Linux driver this is where a capability check goes.",
        },
        {
          lines: '36-38',
          md: 'A failed copy ends the request, so nothing below runs on uninitialised data.',
        },
        {
          lines: '39-41',
          md: 'Two conditions are tested: the index must be inside the table, and the count must fit in the space that remains after it. `CAL_SLOTS - req.first` cannot wrap, because the first test has already established `first < CAL_SLOTS`. If you wrote the test as `first + count > CAL_SLOTS`, it would wrap for large values and let them through.',
        },
        {
          lines: '54-56',
          md: 'This is one range check with both ends. The copy that follows can touch `log` and nothing after it.',
        },
        {
          lines: '62-63',
          md: 'The factory command no longer does anything. In a real code base the build configuration would remove the case from release builds, and a test would confirm that the command number is refused.',
        },
      ],
    }),
    {
      t: 'worked',
      title: 'Choosing the boundary tests for the fixed handler',
      problem: `You have the fixed \`sensor_ioctl()\` above, with \`CAL_SLOTS = 16\` and \`LOG_SIZE = 64\`, and \`first\`, \`count\` and \`len\` as 32-bit unsigned values. Choose the requests a host test harness should send so that each check is shown to hold on both sides of its boundary, and say what result each must give.`,
      steps: [
        {
          ask: 'For `CMD_SET_CAL`, which values sit on each side of the index and count boundaries?',
          md: 'Accept: `first = 15, count = 1` (the last slot) and `first = 0, count = 16` (the whole table). Reject with `DRV_EINVAL`: `first = 16` (one past the end), `first = 15, count = 2` (runs one slot over, since 16 - 15 = 1), `count = 0`, and `first = 0, count = 17`.',
        },
        {
          ask: 'Why also send `first = 1, count = 0xFFFFFFFF`, and what would the tempting form `first + count > CAL_SLOTS` do with it?',
          md: 'In 32-bit arithmetic 1 + 0xFFFFFFFF wraps to **0**, and 0 > 16 is false, so the sum form would accept a request that writes far past the table. The fixed handler computes 16 - 1 = 15 and rejects 0xFFFFFFFF > 15. This one request tells you which form was written.',
        },
        {
          ask: 'Which lengths test `CMD_GET_LOG`?',
          md: 'Accept: `len = 1` and `len = 64`. Reject: `len = 0`, `len = 65`, and `len = 0xFFFFFFFF`. The last one matters because it is the bit pattern of -1: the old signed version saw -1, which is not greater than 64, and let it through.',
        },
        {
          ask: 'How do you test authorisation, and what do you compare?',
          md: 'Send an otherwise valid `CMD_SET_CAL` from a caller with `is_admin = false`, and send `CMD_FACTORY_MODE` from any caller. Both must return `DRV_EPERM`. Snapshot the whole structure before each rejected request and compare it afterwards: a rejection that still changed `cal`, `factory_mode` or anything else is a failure, whatever the return code.',
        },
        {
          ask: 'Where do these tests run?',
          md: 'First in the host harness, also under the address and undefined-behaviour sanitizers, then against the real driver on a development unit you own. Never against a product in service: a check that turns out to be wrong corrupts kernel memory.',
        },
      ],
      takeaway:
        'For every check, test the last accepted value, the first rejected value, zero and the maximum of the type, and compare the state after each rejected request, not only the return code. One wrap-around request (here `first = 1, count = 0xFFFFFFFF`) tells you whether a bound was written in a form that can overflow.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Hostile requests belong on a development unit',
      md: `Boundary tests and fuzzing exist to find the request a driver gets wrong. On a real kernel, the request it gets wrong can corrupt kernel memory, hang the device or damage data on its storage.

So run the request-parsing logic on the host first, then test the real driver on a development unit you own, with a known-good image you can restore and no data you need on it. Turn on the kernel's debugging aids in that development build so a failure is reported where it happens. Never point these tests at a unit in service or at equipment that belongs to someone else.`,
    },
    `Look at what the fix needed: no cryptography and no new mechanism, only a handful of comparisons placed before the data is used. The checks are easy to write. Driver vulnerabilities of this kind persist because nobody reads the handler with a hostile caller in mind.

**Verifying a driver.** Review every handler against the seven origins above. Build the request-parsing logic on the host, as this lesson did, and test the boundary values of each field. Then run the same harness under a fuzzer (the testing lessons in Firmware Engineering).

On the target, run the kernel's own debugging aids for memory and locking errors in development builds. On the release image, confirm that the node's mode and group are right and that unprivileged callers are refused each privileged command.

## Keeping the kernel patched on a long-lived product

Sound drivers of your own aren't enough. The rest of the kernel is millions of lines maintained by other people, in which defects are found and fixed continuously, and a gateway may be in service for ten or fifteen years.

Row five of the escalation table, a kernel defect reachable from a foothold, is answered mainly by one control: the fix must reach the device.

**How kernel fixes are delivered.** The kernel project publishes *stable* releases for recent versions. It also maintains selected *longterm* series for years, back-porting fixes into them as frequent point releases. kernel.org lists the series that are currently maintained and their projected end dates. Industry projects exist to maintain some series for longer still, for industrial products.

So a product should sit on a maintained longterm series and take its point releases routinely.

**Why you can't pick out only the security fixes.** It would be less work to take only the fixes that matter for security. That doesn't work, for two reasons. Many fixes aren't identified as security-relevant when they're made. And the kernel project now assigns vulnerability identifiers to fixes in large numbers, so evaluating each one by hand isn't feasible.

The workable policy has two parts. Take *all* updates of your series. Then use your kernel configuration to decide urgency, since a flaw in a filesystem or driver that your kernel doesn't build can't affect your product.

**Where long-lived products get stuck.** The usual obstacle is the one named earlier: the system-on-chip vendor's kernel. The vendor forks one kernel version, adds a large body of out-of-tree code to support the chip, and stops updating it when the next chip is released.

The kernel deliberately doesn't keep its internal driver interfaces stable. So moving those drivers to a newer series is real engineering work, and the product stays on a kernel that no longer receives fixes.

Here's what to do about it, in the order the decisions arise:

1. **At hardware selection**, treat kernel support as a requirement. How much of the chip is supported by the mainline kernel? For how long does the vendor commit, in writing, to tracking a maintained series? This belongs next to price and performance in the comparison.
2. **In the design**, keep your own kernel changes small, submit drivers upstream where possible, and move device logic to user space where timing allows (the decision above). Every out-of-tree line is a line you must port.
3. **In the configuration**, build only what the product uses. A smaller kernel has fewer applicable flaws and fewer urgent updates.
4. **In the infrastructure**, make updating cheap: an automated build of the image, automated regression tests on real hardware or an emulator, and the A/B update mechanism from *Secure firmware updates and anti-rollback*, which must be able to replace the kernel and not only the application. If a kernel update takes a quarter of manual testing, it won't happen often enough.
5. **In the product's commitments**, publish how long security updates will be provided and what happens afterwards, as set out in *A security lifecycle for a product*. An honest end-of-support date is better than a device that silently stops being maintained.

**When a fix can't be shipped quickly**, reduce reachability instead: tighten a service's system-call filter, remove a module, restrict a device node, disable the affected feature. These are the same controls as before, used as a temporary mitigation. That's another reason to have them in place beforehand.

**Detection.** Kernel warnings, unexpected faults in a driver, a service terminated by its system-call filter and authorisation failures on a management interface are all signals that someone may be probing. Record them where an adversary with a foothold can't erase them, and forward counts to your monitoring. The detection and response lessons later in this section build on that.

## Harder application: reviewing the flash-write service

For this one we go back to the microcontroller from the RTOS isolation lesson. Its privileged flash-write service is the only code allowed to drive the flash controller, and the unprivileged update task calls it with \`(slot, offset, buffer, length)\` to store each chunk of a new image.

Treat that service the way this lesson treated the driver:

- List every argument and the check it needs, including whose memory \`buffer\` must lie in and which flash range the writes must stay within.
- Decide who is authorised to call it and how the service knows its caller.
- Identify a double-fetch risk if the update task shares its buffer with the comms task.
- State what a compromised update task can still do after all your checks pass, and which control from *Secure firmware updates and anti-rollback* bounds that.

Then map the five rows of the escalation table onto this system. For each row, say whether an equivalent path exists on a microcontroller with an MPU-backed RTOS, and what closes it.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Taking kernel updates without bricking units',
      md: `Taking every point release is the right policy, and each one is still a change to the most privileged code on the device. An update can fail to boot on your board, or leave an out-of-tree driver that no longer loads, which for the gateway means no sensor readings.

So build every kernel update into the full image, run the automated regression tests on real hardware or an emulator, and deliver it through the A/B mechanism, whose fallback slot you have tested. Roll it out to a few of your own units before the fleet. The same staging applies to a temporary mitigation such as removing a module: check first that nothing the product needs depends on it.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'The Linux kernel documentation (driver API, admin guide, security)',
          url: 'https://docs.kernel.org/',
          note: 'Search for the user-access helpers, the ioctl guidance for driver authors, and the tainted-kernel description.',
        },
        {
          title: 'The Linux kernel documentation: the Linux kernel driver interface',
          url: 'https://docs.kernel.org/process/stable-api-nonsense.html',
          note: 'Why in-kernel interfaces change between versions, and what that means for out-of-tree drivers.',
        },
        {
          title: 'kernel.org: active kernel releases (stable and longterm series)',
          url: 'https://www.kernel.org/category/releases.html',
        },
        {
          title: 'The Linux kernel documentation: kernel self-protection',
          url: 'https://docs.kernel.org/security/self-protection.html',
        },
        {
          title: 'CWE-782: Exposed IOCTL with Insufficient Access Control',
          url: 'https://cwe.mitre.org/data/definitions/782.html',
        },
        {
          title: 'CWE-129: Improper Validation of Array Index',
          url: 'https://cwe.mitre.org/data/definitions/129.html',
        },
        {
          title: 'CWE-367: Time-of-check Time-of-use (TOCTOU) Race Condition',
          url: 'https://cwe.mitre.org/data/definitions/367.html',
        },
        { title: 'CWE-862: Missing Authorization', url: 'https://cwe.mitre.org/data/definitions/862.html' },
        { title: 'CWE-269: Improper Privilege Management', url: 'https://cwe.mitre.org/data/definitions/269.html' },
        {
          title: 'MITRE EMB3D threat model',
          url: 'https://emb3d.mitre.org/',
          note: 'Device properties and threats for embedded operating systems and drivers, with mitigations.',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A product confines every service with its own user, capabilities and a system-call filter. Why does a memory-corruption defect in one kernel driver still put the whole device at risk?',
      kind: 'arch',
      choices: [
        {
          t: 'Those confinements are enforced by kernel code and data, which the defect can alter',
          ok: true,
          why: 'User IDs, capability sets and filters are kernel data structures. Code that can write kernel memory can change them, or avoid the checks entirely.',
        },
        {
          t: 'Drivers run in a special user account that is a member of every group on the system, so they can open any file',
          why: 'Driver code does not run as a user account at all. It executes in kernel mode, where user and group checks are not applied.',
        },
        {
          t: 'System-call filters are switched off automatically while a process is inside a driver, to avoid slowing it down',
          why: 'A filter is consulted when a system call is entered, and it is never suspended. The problem is what happens inside the kernel after a call the filter allowed.',
        },
        {
          t: 'Each driver is given its own address space, so a defect there cannot be seen or stopped by the rest of the kernel',
          why: 'It is the other way round. In a monolithic kernel all drivers share one address space with the core kernel, and that sharing is what makes one defect so serious.',
        },
      ],
    },
    {
      q: 'An ioctl handler copies a request structure from the caller, checks `req.len <= 64`, then later copies the structure from the caller a second time and uses `req.len` from the second copy. What is the weakness?',
      kind: 'code',
      choices: [
        {
          t: 'The caller can change the value between the two copies',
          ok: true,
          why: 'Another thread of the calling process can modify its own memory at any moment. So the value that was checked and the value that is used may differ.',
        },
        {
          t: 'Copying twice doubles the stack usage of the handler, which will overflow the kernel stack on small systems',
          why: 'The second copy overwrites the same local structure, so stack use does not grow. The weakness is about whether the data can be trusted.',
        },
        {
          t: 'The second copy fails, because user memory may be read only once per system call',
          why: 'There is no such limit. The kernel will read the same user address as many times as it is asked to, which is why the handler has to choose not to.',
        },
        {
          t: 'The comparison should be `<` and not `<=`, so a length of exactly 64 overruns the buffer by one byte',
          why: 'For a 64-byte buffer, a length of 64 is the largest valid value, so the boundary is right. Look at where the value used later comes from.',
        },
      ],
    },
    {
      q: 'In this handler fragment, `first` and `count` are `uint32_t` values supplied by the caller and `TABLE` is 16. Which check correctly ensures that `table[first] .. table[first + count - 1]` stays inside the table?',
      code: C`
/* A */ if (first + count > TABLE) return -1;
/* B */ if (first >= TABLE || count > TABLE - first) return -1;
/* C */ if (first > TABLE || count > TABLE) return -1;
/* D */ if (count > TABLE) return -1;`,
      kind: 'code',
      choices: [
        {
          t: 'B',
          ok: true,
          why: 'Once `first < TABLE` is established, the subtraction cannot wrap. Comparing `count` with the remaining space then covers every combination of the two values.',
        },
        {
          t: 'A, because adding the two values and comparing with the table size tests the last index directly',
          why: 'The 32-bit sum wraps for large inputs. Try `first = 0xFFFFFFF0` and `count = 0x20`: they add up to 0x10, which passes.',
        },
        {
          t: 'C, because each value is individually within the size of the table',
          why: 'Two values that are each acceptable can still combine to exceed the table. For example, `first = 15` with `count = 16` passes and writes 15 entries too many.',
        },
        {
          t: 'D, because the number of entries written is what determines whether the table overflows',
          why: 'The starting position matters as much as the count. A single entry written at index 1000 is far outside the table.',
        },
      ],
    },
    {
      q: 'A vendor driver creates `/dev/acme_sensor` with mode 0666. The handler is later fixed so that all its bounds checks are correct. Is the node permission still a finding?',
      kind: 'security',
      choices: [
        {
          t: 'Yes: every process can still reach the driver and use all of its commands',
          ok: true,
          why: 'Correct bounds checks say nothing about who may issue commands. Restricting the node removes callers that have no need for the device, and it shields any defect that has not been found yet.',
        },
        {
          t: 'No, because once the bounds checks are right the driver has no remaining attack surface',
          why: 'Review rarely finds everything. And legitimate commands such as calibration can still be abused by callers that should not have them.',
        },
        {
          t: 'No, because device nodes ignore permission bits and rely on the driver to identify the caller',
          why: 'The kernel applies ordinary permission checks when a node is opened. Mode and ownership are the first layer of access control for a driver.',
        },
        {
          t: 'Yes, but only because mode 0666 allows other users to delete the node and break the sensor daemon',
          why: 'Whether an entry can be deleted depends on the permissions of the directory that contains it. The file mode governs who may open the node.',
        },
      ],
    },
    {
      q: 'A web interface shows the "update firmware" button only to administrators. The request handler on the device checks that the session is logged in and then starts the update. What has been left out?',
      kind: 'security',
      choices: [
        {
          t: 'Authorisation of the operation on the server side',
          ok: true,
          why: 'Any logged-in user can send the request directly, without the button. So the component that performs the action has to check that this identity may perform this operation.',
        },
        {
          t: 'Authentication, because a session that is logged in has not actually proved who the user is',
          why: 'The session was established by a login, so identity has been checked. The gap is in deciding what that identity is permitted to do.',
        },
        {
          t: 'Encryption, because hiding a button offers no protection unless the page is delivered over TLS',
          why: 'Transport encryption protects data in transit from third parties. It does nothing about a legitimate, low-privileged user sending a request.',
        },
        {
          t: 'Rate limiting, because administrators might press the update button too often',
          why: 'Limiting attempts deals with guessing and resource exhaustion. The problem here is that the wrong users can perform the action even once.',
        },
      ],
    },
    {
      q: 'An adversary has code running as an unprivileged service user. Which of these, if present on the device, gives the most direct route to root without any memory-corruption defect?',
      kind: 'security',
      choices: [
        {
          t: 'A start-up script run by root that the service user is able to modify',
          ok: true,
          why: 'At the next boot, root will execute whatever the script contains. This is purely a configuration error, and the adversary needs no further flaw.',
        },
        {
          t: 'A read-only root filesystem protected by dm-verity',
          why: 'This is a control. It prevents the adversary from replacing system files, so it removes escalation paths.',
        },
        {
          t: 'A system-call filter on the service that permits only the calls the service uses',
          why: 'A filter reduces the kernel interface available from the foothold, so it makes escalation harder.',
        },
        {
          t: 'A second unprivileged service running under a different user ID',
          why: 'Reaching another unprivileged identity is a sideways move at best. That identity holds no authority over the system.',
        },
      ],
    },
    {
      q: 'A team selects a system-on-chip whose only Linux support is a vendor kernel based on a series that is no longer maintained, with a large set of out-of-tree drivers. What is the main long-term security consequence?',
      kind: 'concept',
      choices: [
        {
          t: 'Kernel fixes will not reach the product without costly porting work',
          ok: true,
          why: "Fixes are published for maintained series. Carrying the vendor's drivers to such a series is real engineering work, because kernel-internal interfaces change.",
        },
        {
          t: 'The device cannot use secure boot, because only mainline kernels can be signed',
          why: 'A boot chain verifies whatever image is signed with the right key. Signing does not depend on where the kernel source came from.',
        },
        {
          t: 'Out-of-tree drivers run in user mode, so they are unable to access the hardware at full speed',
          why: 'A vendor kernel module runs in kernel mode like any other driver. Where it came from affects how well it is reviewed and maintained, and has no effect on its privilege.',
        },
        {
          t: 'The kernel will stop booting once the series reaches its published end-of-life date',
          why: 'End of maintenance means that no further fixes are released. The existing kernel keeps running, with its known flaws unrepaired.',
        },
      ],
    },
    {
      q: "A serious flaw is announced in a network protocol module of the Linux kernel. Your product's kernel configuration does not build that module. What follows?",
      kind: 'concept',
      choices: [
        {
          t: 'The flaw is not present in your image, so the update is not urgent for it',
          ok: true,
          why: 'Code that was not compiled cannot be reached. This is why a minimal configuration reduces both your exposure and the number of emergency updates. You still take the series update routinely.',
        },
        {
          t: 'The product is affected anyway, because all kernel source code is loaded into memory regardless of configuration',
          why: 'Only the options selected at build time are compiled into the kernel or its modules. The rest of the source tree is not in the image.',
        },
        {
          t: 'The product must be recalled, since kernel flaws cannot be fixed by a software update',
          why: 'The kernel is replaced by the same update mechanism as the rest of the image, provided that mechanism was designed to cover it.',
        },
        {
          t: 'The configuration should be changed to build the module, so that the fix can then be applied to it',
          why: 'Adding unused code enlarges the attack surface. You are in the stronger position with the module left out.',
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { DRV_VULN, DRV_FIXED };
