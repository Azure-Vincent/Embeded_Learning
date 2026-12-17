import { C, code, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const AUDIT = C`
# 1. Who is running, and as which user?
ps -eo user,pid,args

# 2. What is listening, on which address, and which process owns the socket?
ss -tulpn

# 3. Programs that run with their owner's or group's identity (set-user-ID / set-group-ID)
find / -xdev -type f \( -perm -4000 -o -perm -2000 \) -ls

# 4. Files any user may modify, and world-writable directories without the sticky bit
find / -xdev -type f -perm -0002 -ls
find / -xdev -type d -perm -0002 ! -perm -1000 -ls

# 5. Executables that carry file capabilities
getcap -r / 2>/dev/null

# 6. Accounts whose password field is not locked (an empty field means "no password")
awk -F: '$2 !~ /^[!*]/ { print $1 }' /etc/shadow

# 7. How each filesystem is mounted, and what the kernel was told at boot
findmnt -o TARGET,SOURCE,FSTYPE,OPTIONS
cat /proc/cmdline
`;

const UNIT = C`
# /etc/systemd/system/webui.service  (fragment)
[Service]
ExecStart=/usr/bin/webui --port 80
User=webui
Group=webui

# Privilege: one capability, and no way to gain more
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=yes

# Filesystem view
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ReadWritePaths=/var/lib/webui

# Kernel interface
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
SystemCallFilter=@system-service
SystemCallArchitectures=native
MemoryDenyWriteExecute=yes
`;

const VERITY = C`
# Build time, on the build machine: compute the hash tree for the root filesystem image.
# The command prints the root hash, which goes into the SIGNED boot data.
veritysetup format rootfs.squashfs rootfs.hashtree

# Boot time, in the early user space started by the verified kernel:
# open the data partition through dm-verity, then mount the mapped device.
veritysetup open /dev/mmcblk0p3 rootfs /dev/mmcblk0p4 "$ROOT_HASH"
mount -o ro /dev/mapper/rootfs /newroot
`;

const FSTAB = C`
# /etc/fstab  (fragment)
# device              mount   type      options                          dump pass
/dev/mapper/rootfs    /       squashfs  ro                               0    0
/dev/mmcblk0p5        /data   ext4      rw,nosuid,nodev,noexec           0    2
tmpfs                 /tmp    tmpfs     rw,nosuid,nodev,noexec,size=16m  0    0
`;

const SSHD = C`
# /etc/ssh/sshd_config  (fragment, OpenSSH)
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitEmptyPasswords no
PubkeyAuthentication yes
AllowUsers service
MaxAuthTries 3
X11Forwarding no
AllowTcpForwarding no
`;

const SYSCTL = C`
# /etc/sysctl.d/90-hardening.conf  (fragment)
kernel.dmesg_restrict = 1            # kernel log readable by privileged processes only
kernel.kptr_restrict = 2             # hide kernel addresses in /proc and logs
kernel.unprivileged_bpf_disabled = 1 # only privileged processes may load BPF programs
kernel.kexec_load_disabled = 1       # no replacing the running kernel
fs.protected_symlinks = 1            # blunt symlink tricks in world-writable directories
fs.protected_hardlinks = 1
`;

export default {
  id: 'def-b-linux-hardening',
  title: 'Embedded Linux security: users, confinement and a verified root filesystem',
  minutes: 60,
  summary:
    "Linux gives a device processes, users and a kernel boundary, and most embedded images throw them away by running everything as root. You'll learn how to audit an image, confine each service, and carry the chain of trust into the root filesystem with dm-verity.",
  skills: ['def-b-linux-audit', 'def-b-service-sandbox', 'def-b-verity-chain'],
  blocks: [
    `## What hardening an embedded Linux image means

Linux gives a device separate processes, user identities, file permissions and a kernel boundary between them. Those are protection mechanisms, but they only protect anything if the image uses them.

**Hardening** an image means using them. Each service runs with only the access it needs, unneeded services and tools are removed, and the root filesystem is read-only and verified. Without hardening, a defect in any one service gives control of the whole device, and a compromise can be made permanent by writing to storage.

Why would an image not use what Linux provides? Most embedded images start from a board vendor's reference image, and that image runs everything as root.

Our example for this lesson is a building-automation gateway that runs Linux on an application processor. It has a web interface for the installer, a cloud agent, a daemon that reads field sensors and an SSH server for the vendor's support staff. Here's its process list, simplified:`,
    {
      t: 'ascii',
      text: `
USER   PID  COMMAND
root     1  /sbin/init
root   212  /usr/sbin/telnetd -l /bin/sh
root   230  /usr/bin/webui --port 80
root   241  /usr/bin/sensord --dev /dev/acme_sensor
root   260  /usr/sbin/sshd
root   275  /usr/bin/cloud-agent
root   301  /usr/bin/gdbserver --multi :2345`,
      caption: "This is the process list of the fictional gateway as shipped by the board vendor's reference image.",
    },
    `Look at the first column: every process runs as root. To see why that matters, take the web interface, which is the component that parses the most untrusted input. If it contains one defect that lets a request run a command of the sender's choosing, that command runs as root on this device.

The same defect would be far more limited if the web interface ran as a user called \`webui\` that owned nothing but its own data directory. The sections below describe what the operating system offers and why the reference image doesn't use it. After the audit example, a prediction asks you to compare the two cases.

## When a device runs Linux instead of an RTOS

The previous lesson dealt with a microcontroller: one address space, an [[MPU]] with a handful of regions, a kernel linked into the application. Application processors (Arm Cortex-A, the larger RISC-V cores) add a memory management unit, and with it a different model. It has three parts.

- **The [[MMU]] and virtual memory.** Every memory access a program makes uses a *virtual* address. The MMU translates it to a physical address through page tables that the kernel controls. So two programs can use the same virtual address and reach different physical memory. And a page that isn't in a program's tables doesn't exist as far as that program is concerned.
- **Processes.** A **process** is a running program with its own page tables, and therefore its own address space. One process can't read or write another's memory unless the kernel sets up sharing. This is the isolation you built by hand with MPU regions in the last lesson, except that here it's provided by default, with as many domains as you have processes.
- **Kernel mode and user mode.** The kernel runs at a higher processor privilege level and owns the page tables, the interrupt controller and every device. Processes run in user mode, and they reach hardware and each other only through system calls. The kernel validates each call, as the SVC handler did.

You choose Linux when a product needs what this model carries with it: full network stacks, filesystems, USB host support, a large driver base, the ability to run several independently developed programs. Those benefits come with costs, and the costs are relevant to security:

| | RTOS on a microcontroller | Linux on an application processor |
|---|---|---|
| Code that runs with full privilege | tens of thousands of lines | a kernel of many millions of lines, of which your configuration builds a fraction |
| Isolation between components | built deliberately (previous lesson) | present by default between processes |
| Third-party software in the image | a few libraries | hundreds of packages, each with its own defects and updates |
| Typical update size | hundreds of kilobytes | tens to hundreds of megabytes |
| Maintenance over the product's life | the firmware and its libraries | all of the above, for years (next lesson) |`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'RTOS or Linux?',
      md: `Choose on function first. If the product needs a browser-facing web server, containerised applications or drivers that exist only for Linux, an RTOS will cost you more than it saves. If it reads sensors and speaks one protocol, Linux brings a large body of privileged code and a patching obligation that the function doesn't justify.

From a security standpoint neither is "more secure". Linux gives you stronger isolation out of the box and a much larger [[Attack surface]]. An RTOS gives you a small trusted base and no isolation unless you build it.

Many designs use both: a Linux processor for connectivity and a microcontroller for the safety- or key-critical function, with a narrow, authenticated link between them.`,
    },
    `## Users, permissions and why everything runs as root

How does Linux decide whether a process may open a file? It attaches an identity to every process: a user ID (UID) and one or more group IDs. Every file, directory and device node has an owner, a group and nine permission bits (read, write, execute for owner, group and others). When a process opens a file, the kernel compares the two.

This is called *discretionary* access control, because the owner of an object decides who may use it.

UID 0, **root**, is special. Traditionally the kernel skips permission checks for root altogether. A root process can read every file, signal every process, load kernel modules, write to raw storage and reconfigure the network.

Now look back at the process list. Everything running as root is the usual embedded failure, catalogued as CWE-250, and its causes are ordinary ones:

- the board vendor's reference image starts everything from one script as root, because that's the quickest way to demonstrate the hardware;
- services need hardware: a device node, a GPIO, a low-numbered network port. As root it "just works". As a user it needs a group, a rule or a capability that somebody has to configure;
- there is one human user, so the multi-user machinery looks irrelevant. But on a device, the "users" are the *programs*. Separate identities are how you tell the kernel that the web interface has no business reading the cloud agent's credentials.

When every service is root, the process boundary still exists but protects nothing. Any service can read any other's files and memory (through debugging interfaces) and can change the system itself.

So **a defect anywhere is a defect everywhere**. That's the single-address-space problem of the previous lesson, reproduced on a system that had the means to avoid it.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Treating the reference image as a product',
      md: `A vendor's demonstration image is built to show that the hardware works. That means every service enabled, root logins, a known default password, debugging tools installed. Shipping it with your application added is the most common origin of the findings in this lesson.

Build your own image from a minimal base instead (the build systems used for embedded Linux let you choose packages individually). Add what the product needs, and keep the list of installed packages under review the way you review source code.`,
    },
    `## Worked example: auditing an image

Before you can fix an image you need to know what's in it, so an audit starts by collecting facts. The commands below are standard tools. Run them on an image you built or a board you own. ${SCOPE}

Minimal systems based on BusyBox provide the same information with fewer options (\`ps\` and \`netstat\` in place of the first two), so adapt the syntax to what's installed.`,
    code(AUDIT, 'reviewed', {
      lang: 'sh',
      caption:
        'This is a first-pass audit of a Linux image. It was written against the standard man pages and has not been run on a target here. Run it as root on a system you own so that nothing is hidden from the search.',
      explain: [
        {
          lines: '2',
          md: 'In this output the first column is the finding. Every line that says `root` needs a reason. You should expect `init` and a few system daemons, and question everything else.',
        },
        {
          lines: '5',
          md: 'Each listening socket is an entry point from the network. Look at the address it listens on: `0.0.0.0` or `::` means every interface, and `127.0.0.1` means local only. A debug service listening on all interfaces is a common leftover.',
        },
        {
          lines: '8',
          md: "A [[Setuid program]] runs with its owner's identity, whoever starts it. So each one owned by root is privileged code that any local user can feed arguments and environment to. The list should be short, with every entry justified.",
        },
        {
          lines: '11-12',
          md: "If anyone may write a file, and root later executes or parses it, that file is a path to root. The second command finds shared directories that lack the sticky bit, where one user may rename or delete another's files.",
        },
        {
          lines: '18',
          md: 'A field beginning with `!` or `*` cannot be used to log in. Anything else is a usable password hash or, if the field is empty, an account with no password at all.',
        },
        {
          lines: '21-22',
          md: 'The mount options show whether the root filesystem is writable and whether data partitions allow execution. The kernel command line shows the console, the root device and any debugging switches left on.',
        },
      ],
    }),
    `Let's apply the audit to the gateway. It gives findings you can rank at once: an unauthenticated root shell on telnet, a debugger listening on the network, and five services with no reason to be root. Commands 6 and 7 (output not shown) add two more: a root account with the vendor's default password, and a writable root filesystem.`,
    {
      t: 'check',
      questions: [
        {
          q: 'On your test unit, `ss -tulpn` lists `gdbserver` on `0.0.0.0:2345` and a helper of the web interface on `127.0.0.1:8080`. Which finding do you rank first?',
          kind: 'security',
          choices: [
            {
              t: 'gdbserver, since it listens on every interface',
              ok: true,
              why: '`0.0.0.0` means any network interface, so anyone who can reach the device can talk to a debugger server that controls processes on it. The helper on `127.0.0.1` answers only processes on the device itself.',
            },
            {
              t: 'The helper, because a port above 1024 means it has no access control',
              why: 'A port number says nothing about authentication. What limits the helper is the address it listens on, which is local only.',
            },
            {
              t: 'Both equally, because any listening socket is reachable from the network',
              why: 'The address column is the point of the check. `127.0.0.1` is the loopback address, which other machines cannot reach.',
            },
            {
              t: 'Neither, because `ss` only lists sockets that root opened itself',
              why: 'Run as root, the command lists every socket with its owning process, whoever opened it. Two real entry points were found.',
            },
          ],
        },
      ],
    },
    {
      t: 'predict',
      q: "The web interface has a command-injection defect. Consider two builds. In build A it runs as root, as shipped. In build B it runs as user `webui`, which owns only `/var/lib/webui`; no other change is made. In which build can the injected command read the cloud agent's credential file, which is owned by root with mode 0600?",
      choices: [
        {
          t: 'Build A only',
          ok: true,
          why: 'Mode 0600 grants access to the owner alone. In build A the command runs as root, and for root the permission check is bypassed. In build B the kernel compares UID `webui` with the owner, finds no match and no permission for "others", and refuses.',
        },
        {
          t: 'Both, because a command started by a network service always inherits root from the init process',
          why: 'A child process inherits the identity its parent has at the moment the child is started. So once a service has been started as `webui`, everything it launches is `webui` too.',
        },
        {
          t: 'Neither, because mode 0600 hides the file from every process except the cloud agent itself',
          why: 'The kernel checks permissions against the user identity of the process. It does not look at which program is asking. Any process running as the owner, or as root, passes the check.',
        },
        {
          t: 'Build B only, because an unprivileged user can read files that root has locked for its own safety',
          why: 'This has it the wrong way round: unprivileged users get the least access. On this file the permission bits for "others" are all clear.',
        },
      ],
      reveal:
        'One line of configuration turned "the adversary has the cloud credentials, the firmware and the device" into "the adversary has the web interface". Build B isn\'t finished, though. `webui` can still open network connections, run every program installed on the device, read every world-readable file and call the kernel\'s full system-call interface. The next section shrinks those too.',
    },
    `## Shrinking what a service can do

A dedicated user is the first step. Linux provides three further mechanisms that narrow a process below what its user could do, and one way to apply them together. We'll take them in turn.

### Capabilities: one slice of root's power

Some operations need more than an ordinary user has: binding to a TCP port below 1024, configuring a network interface, setting the clock. The traditional answer was "run as root", which grants every privilege in order to obtain one.

A [[Linux capability]] is one named slice of root's power. A process can hold \`CAP_NET_BIND_SERVICE\` and nothing else, and it's then an ordinary user that happens to be allowed low ports.

Capabilities aren't all the same size. Some are narrow. Others are close to being root again, such as \`CAP_SYS_ADMIN\` (a large, miscellaneous set of administrative operations), \`CAP_SYS_MODULE\` (loading kernel code) and \`CAP_DAC_OVERRIDE\` (ignoring file permissions). The capabilities(7) manual page lists them all. Read the entry before you grant one.

### Namespaces: a private view of the system

A **namespace** gives a process its own view of a system resource. There are several kinds:

- In a private **mount** namespace the process sees a filesystem tree you chose, perhaps without \`/home\` and with \`/usr\` read-only.
- In a private **network** namespace it sees only the interfaces you placed there, possibly none.
- **PID** namespaces hide other processes.
- **User**, **IPC** and **UTS** namespaces isolate identities, shared-memory objects and the host name.

Containers are built from namespaces plus the other mechanisms in this section. You can also apply them to a single service without any container tooling.

### Seccomp: fewer system calls

The kernel offers several hundred system calls, and a typical daemon uses a few dozen. Every other call is unused attack surface. Here's why: if there's a kernel defect in a system call the service never needed, code that takes over the service can still reach it.

[[Seccomp]] lets a process install a filter listing the calls it may make. Anything else fails or terminates the process, according to the filter. The filter is inherited by child processes and can't be removed.

### Putting them together in one unit file

On images that use systemd as the init system, each of these mechanisms is a line in the service's unit file. The directives are documented in systemd.exec.`,
    code(UNIT, 'reviewed', {
      lang: 'text',
      caption:
        'This is the confinement for the web interface, written against the systemd.exec documentation and not run here. Which directives are available depends on the systemd version and on kernel options. `systemd-analyze security webui.service` reports what is in effect on your image.',
      explain: [
        {
          lines: '4-5',
          md: 'The service is started as its own user and group. You create them at image build time, with no password and no login shell.',
        },
        {
          lines: '8-9',
          md: 'The ambient set gives the non-root process the one capability it needs for port 80. The bounding set is the ceiling for the process and its descendants, so nothing outside it can ever be acquired.',
        },
        {
          lines: '10',
          md: 'After this line, executing a setuid program or one with file capabilities grants nothing. That closes the route from this service to root through a privileged helper program.',
        },
        {
          lines: '13-17',
          md: "These lines set up a private mount namespace. The whole filesystem is read-only to this service except one directory, home directories are invisible, and `/tmp` is private. `/dev` contains only harmless pseudo-devices, so the sensor's device node cannot be opened from here.",
        },
        {
          lines: '20',
          md: 'The service may create internet and Unix-domain sockets only. Raw packet sockets and exotic protocol families, which have been a source of kernel defects, are refused.',
        },
        {
          lines: '21-23',
          md: "This is the seccomp filter. It is built from a predefined group of system calls that ordinary services need, and it is restricted to the native architecture's call table. The last line adds a rule against memory that is both writable and executable.",
        },
      ],
    }),
    {
      t: 'figure',
      caption:
        'What each part of the webui unit file refuses a hijacked webui process. The layers are independent checks, each applied to the operations it covers. The MAC row applies only if the image has a mandatory access control policy (next section). All of them are enforced by the kernel.',
      svg: `<svg viewBox="0 0 700 470" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="20" y="26" fill="currentColor">layer (from the unit file)</text>
  <text x="300" y="26" fill="currentColor">what a hijacked webui process is refused</text>
  <line x1="20" y1="38" x2="680" y2="38" stroke="var(--line)"/>
  <rect x="20" y="50" width="260" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="150" y="73" text-anchor="middle" fill="currentColor">User=webui</text>
  <text x="300" y="73" fill="currentColor">reading the agent's 0600 credential file</text>
  <rect x="20" y="96" width="260" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="150" y="119" text-anchor="middle" fill="currentColor">capability bounding set</text>
  <text x="300" y="119" fill="currentColor">root powers other than binding port 80</text>
  <rect x="20" y="142" width="260" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="150" y="165" text-anchor="middle" fill="currentColor">NoNewPrivileges</text>
  <text x="300" y="165" fill="currentColor">gaining rights through setuid programs</text>
  <rect x="20" y="188" width="260" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="150" y="211" text-anchor="middle" fill="currentColor">ProtectSystem, ReadWritePaths</text>
  <text x="300" y="211" fill="currentColor">writing anywhere but /var/lib/webui</text>
  <rect x="20" y="234" width="260" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="150" y="257" text-anchor="middle" fill="currentColor">PrivateDevices</text>
  <text x="300" y="257" fill="currentColor">opening the sensor's device node</text>
  <rect x="20" y="280" width="260" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="150" y="303" text-anchor="middle" fill="currentColor">RestrictAddressFamilies</text>
  <text x="300" y="303" fill="currentColor">raw packet sockets, exotic protocols</text>
  <rect x="20" y="326" width="260" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="150" y="349" text-anchor="middle" fill="currentColor">SystemCallFilter</text>
  <text x="300" y="349" fill="currentColor">system calls outside @system-service</text>
  <rect x="20" y="372" width="260" height="36" rx="4" fill="var(--sunk)" stroke="currentColor" stroke-dasharray="5 3"/>
  <text x="150" y="395" text-anchor="middle" fill="currentColor">MAC policy (if used)</text>
  <text x="300" y="395" fill="currentColor">anything outside the policy, even as root</text>
  <rect x="20" y="420" width="660" height="38" rx="4" fill="var(--copper-soft)" stroke="currentColor"/>
  <text x="350" y="444" text-anchor="middle" fill="currentColor">the kernel enforces every one of these checks</text>
</svg>`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Confining a service without stopping it',
      md: `Every directive in a unit file takes something away, and taking away something the service really uses stops it working: a write to a directory that is now read-only, a device node hidden by a private \`/dev\`, a system call outside the filter. Often the service starts and then fails later, on the first code path that needs the missing access.

So confine one service at a time, on a test unit or an image you own. Check \`systemd-analyze security\` for what is in effect, then exercise the service's real function (not only "it started") and read its log for refused operations. Keep the previous unit file so that you can put it back, and ship the change in a release image through the A/B update scheme, so the previous slot is the way back if something was missed.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'You copy the `webui` sandbox lines, including `PrivateDevices=yes`, into the unit for `sensord`, which reads `/dev/acme_sensor`. What happens when you restart `sensord` on the test unit?',
          kind: 'concept',
          choices: [
            {
              t: 'It cannot open the sensor node, so readings stop',
              ok: true,
              why: 'The directive gives the service a private `/dev` with only harmless pseudo-devices, so the sensor node is not there to open. That is right for the web interface and breaks the one service that needs the hardware.',
            },
            {
              t: 'Nothing changes, because the directive only affects network devices',
              why: 'The directive is about device nodes under `/dev`, and hardware nodes such as the sensor\'s are among what it hides.',
            },
            {
              t: 'It can open the node without belonging to the device\'s group',
              why: 'A private `/dev` narrows what the service can see. It never grants access that the service\'s user identity lacks.',
            },
            {
              t: 'The sensor driver is unloaded for every other process as well',
              why: 'The directive changes one service\'s private view of the filesystem. The driver and its node stay as they were for every other process.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Moving sensord off root',
      problem: `On the gateway, \`sensord\` runs as root (PID 241 in the process list). Suppose its documentation and a check on your test unit show that it needs exactly three things: read and write access to \`/dev/acme_sensor\`, a state directory \`/var/lib/sensord\`, and a Unix-domain socket to hand readings to the other services. It binds no network port. Plan the change and roll it out so that readings never stop on a unit in service.`,
      steps: [
        {
          ask: 'Which identity should it run as, and how does it keep access to the device node?',
          md: 'Create a user and group `sensor` at image build time, with no password and no login shell. Change the node from mode 0666 to 0660 with group `sensor`, through the device manager\'s rules (the next lesson shows the rule). Now `sensord` can open the node and other services cannot.',
        },
        {
          ask: 'Which capabilities does it need?',
          md: 'None. It binds no low port and configures nothing in the kernel, so it gets no capabilities at all, and `NoNewPrivileges=yes` stops it gaining any through a setuid program.',
        },
        {
          ask: 'Which of the webui lines carry over, and which must change?',
          md: '`ProtectSystem=strict`, `ProtectHome=yes` and `PrivateTmp=yes` carry over, with `ReadWritePaths=/var/lib/sensord`. `PrivateDevices=yes` must **not** carry over, because it would hide the sensor node. `RestrictAddressFamilies=AF_UNIX` is enough, since it only uses a local socket. `SystemCallFilter=@system-service` is a reasonable start.',
        },
        {
          ask: 'How do you test it before it ships?',
          md: 'On a test unit: restart the service, check `systemd-analyze security sensord.service`, confirm that readings still arrive at the other services, and read the log for refused operations. Then check the negative cases: as `webui`, opening `/dev/acme_sensor` fails; from `sensord`\'s context, writing outside `/var/lib/sensord` fails. Reboot once and repeat, because the node\'s permissions are applied at every boot.',
        },
        {
          ask: 'What is the way back if a unit in the field misbehaves?',
          md: 'The change ships in a release image through the A/B update scheme, so the previous slot, with the old unit, is still there to fall back to. On the bench you can restore the previous unit file. Roll it out to a few units first and watch for missing readings before the rest.',
        },
      ],
      takeaway:
        'Start from what the service really needs, grant exactly that (here, a group on one device node and one writable directory), copy only the sandbox lines that do not remove a need, and test the real function and the refusals before a staged rollout with the old slot as the way back.',
    },
    `What if your image doesn't use systemd? Many embedded images don't, and BusyBox init or another small init system is common. The kernel mechanisms are the same, and other tools apply them. The service can drop privileges itself at start-up (bind the port, then change user and install its filter), a small launcher can do it on its behalf, or a container runtime can.

What matters is that the image has *some* documented place where each service's user, capabilities and filter are stated.

## Mandatory access control: a policy root can't override

Everything so far is discretionary or self-imposed. [[Mandatory access control]] adds a system-wide policy. It's loaded at boot and enforced by the kernel through its security-module framework, and it applies to every process, including those running as root. Linux has two common implementations.

**SELinux** attaches a label (a security context) to every process and every object: files, sockets, device nodes. The policy is a set of rules stating which process label may perform which operation on which object label, and anything not allowed is denied. So a web server confined by policy can't read the cloud agent's files, even if both run as root and even if the file permissions would allow it.

The price is the policy itself. It has to be written or adapted for your image, and labels have to be applied to the filesystem at build time. You should develop it in permissive mode (log, do not block) before switching it to enforcing. It's the mechanism Android relies on, which shows that it scales to consumer devices when the effort is made.

**AppArmor** takes a per-program approach. A profile, attached to an executable by path, lists the files the program may read, write or execute, the capabilities it may use and the kinds of network access it has. Anything else is denied. Profiles are plain text, and you can draft one by running the program in complain mode and reviewing what it tried to do.

AppArmor is easier to adopt for a handful of exposed services. The cost is that it's less comprehensive than a full labelling policy, since unprofiled programs aren't confined.

Either one needs the corresponding option built into the kernel and the user-space tools in the image. A device normally uses one, not both. If you can afford neither, the per-service mechanisms above still remove most of the exposure.

## A read-only, verified root filesystem

Confinement limits a running service. But suppose an adversary *does* reach root. Confinement doesn't stop them from making the change permanent, and it doesn't stop someone with physical access from rewriting the storage while the device is off (the [[Chip-off]] reading from *Physical tampering and the limits of software*, in reverse). For that you need to protect the storage itself, and there are two steps.

**Read-only root.** The first step is to mount the root filesystem read-only, and to use a filesystem format that has no write support at all (squashfs is the common choice). This prevents accidental and casual modification, and it makes every unit in the field identical to the tested image. Data that must change lives on a separate partition.

That isn't enough on its own, because read-only is a mount option. Root can remount, and root or an offline adversary can write to the underlying storage directly.

**Verified root.** The second step is to check the contents. The *Secure boot and the chain of trust* lesson ended with the bootloader verifying a signature over the kernel. Could it do the same for the root filesystem? The root filesystem is hundreds of megabytes, and hashing all of it at every boot would take too long. [[dm-verity]] solves this with a hash tree:`,
    {
      t: 'ascii',
      text: `
                      root hash  <-- in the signed boot data (trusted)
                          |
                 +--------+--------+
                 |  top hash block |          level 2
                 +--------+--------+
            +-------------+-------------+
       +----+----+   +----+----+   +----+----+
       | hashes  |   | hashes  |   | hashes  |   level 1
       +----+----+   +----+----+   +----+----+
        /   |   \\        ...           ...
   +----+ +----+ +----+
   |hash| |hash| |hash|  ...                    level 0: one hash per data block
   +----+ +----+ +----+
     |      |      |
   data   data   data    ...                    root filesystem, read-only
   block  block  block

 On each read: hash the data block, compare with level 0; check that
 level-0 block against level 1; and so on up to the root hash.
 Verified hash blocks are cached, so the cost per read is small.`,
      caption:
        'This is the dm-verity hash tree. Only the root hash needs to be trusted in advance. Everything below it is checked as it is read.',
    },
    `Here's how the tree is used. At build time a tool computes the tree and prints the root hash. At boot the verified kernel (or its verified early user space) is given that root hash and opens the partition through dm-verity. From then on, every block is checked when it's read.

What happens to a block that doesn't match? It isn't returned to the reader. Depending on configuration, the read fails or the system restarts.

The chain of trust now reads: ROM → bootloader → kernel and its boot data (including the root hash) → every block of the root filesystem.

The link that's most often missing is the third one. **The root hash must itself be covered by the verified boot signature**, for example inside the signed kernel image, its signed command line or a signed early-boot filesystem. The kernel can also be configured to demand a signature on the root hash; see the dm-verity documentation.`,
    code(VERITY, 'reviewed', {
      lang: 'sh',
      caption:
        "These are the two halves of a dm-verity set-up, using the veritysetup tool from the cryptsetup project. They were written against the tool's documentation and have not been run here. Partition names are placeholders, and many build systems generate both steps for you.",
      explain: [
        {
          lines: '3',
          md: 'This command reads the whole image once on the build machine, writes the hash tree to a second file and prints the root hash. You flash both files, but only the root hash needs protecting.',
        },
        {
          lines: '7',
          md: 'This creates a mapped block device. Reads from `/dev/mapper/rootfs` are served from partition 3 and verified against the tree on partition 4. `ROOT_HASH` must come from data the bootloader verified, never from an unauthenticated partition or environment variable.',
        },
        {
          lines: '8',
          md: 'The mapped device has no write path. So the filesystem on it is mounted read-only because nothing else is possible.',
        },
      ],
    }),
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Verity with an unprotected root hash, or with everything overlaid',
      md: `Two set-ups look verified and aren't.

In the first, the root hash is read from a plain file or an editable bootloader variable. An adversary who rewrites the filesystem recomputes the tree and replaces the hash, and the forgery verifies.

In the second, a writable overlay is mounted over the whole verified root "so that configuration can be edited". Any file, including executables and start-up scripts, can then be shadowed by an unverified copy on the writable layer.

So keep writable storage to specific data directories, and mount it so that nothing on it executes. Then trace the root hash back to the boot signature on paper before you believe the design.`,
    },
    code(FSTAB, 'reviewed', {
      lang: 'sh',
      caption:
        'These mount options keep code and data apart. They were written against the mount documentation, and the device names are placeholders.',
      explain: [
        { lines: '3', md: 'This is the verified, mapped device from the previous step.' },
        {
          lines: '4-5',
          md: 'Three options do the work here. `noexec` means nothing stored here can be executed directly. `nosuid` means set-user-ID bits are ignored. `nodev` means device nodes created here do not work. With all three, a file an adversary manages to write to the data partition is only data.',
        },
      ],
    }),
    `### What verity leaves uncovered

Verity protects one partition against one kind of change. Three things are outside it.

- **The data partition.** It's writable by design, so a fixed hash can't cover it. Everything read from it (configuration, certificates, scripts if you were unwise enough to keep them there) is untrusted input to the programs that parse it. Authenticate or validate it, and encrypt it with a device-held key if its confidentiality matters (the *Flash encryption and protecting data at rest* lesson).
- **Running memory.** Verity checks blocks read from storage. An adversary with root at run time can still alter processes in memory until the next reboot. So verity restores a known-good state at boot, but it doesn't prevent the initial compromise.
- **Updates.** A verified image can't be patched in place. Updates replace the whole partition, which is what the A/B scheme of *Secure firmware updates and anti-rollback* already assumed.`,
    {
      t: 'predict',
      q: 'A gateway boots through verified boot into a dm-verity root filesystem whose root hash is inside the signed kernel image. An adversary who has obtained root at run time writes directly to the underlying flash partition and replaces a few blocks of `/sbin/init` with their own code, then the device reboots. What happens?',
      choices: [
        {
          t: 'Reads of the altered blocks fail verification, so the modified code never runs',
          ok: true,
          why: "The hashes of those blocks no longer chain up to the trusted root hash. The device may fail to boot that slot. That's an availability loss and a reason to keep a fallback slot, but the device does not execute the adversary's version.",
        },
        {
          t: 'The modified init runs, because dm-verity only protects files that are opened through the read-only mount',
          why: 'Verification happens at the block layer, beneath the filesystem. It applies to every block returned from the device, whichever file the block belongs to and however it was changed.',
        },
        {
          t: 'The bootloader detects the change, because the bootloader hashes the whole root filesystem before starting the kernel',
          why: 'The point of the hash tree is that nobody hashes the whole filesystem at boot. The bootloader verifies the kernel image, and blocks are checked later, as they are read.',
        },
        {
          t: 'The modified init runs once, and dm-verity then repairs the blocks from its hash tree on the next boot',
          why: 'A hash can show that a block is wrong, but it does not contain the data needed to restore the block. Repair needs separate redundancy. And nothing is executed before it has been verified.',
        },
      ],
      reveal:
        "The adversary has moved from a persistent compromise to a denial of service that an A/B update scheme can recover from. Now ask what else that root access could have written. A configuration file on the data partition that a root-owned service parses at start-up isn't protected by any of this.",
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'A verified root fails closed, so test the failure first',
      md: `dm-verity is designed to refuse data it cannot verify, and that includes your own mistakes. A root hash in the signed boot data that doesn't match the image, a hash partition that is too small, or a service that still expects to write to \`/\` will stop a unit from booting that slot or leave a service dead.

So bring it up on a development unit you own, with both A/B slots and the fallback between them checked first. Corrupt one block on purpose and confirm that the unit recovers to the other slot before any unit in service receives a verified image. Then roll it out to a few units before the rest.`,
    },
    {
      t: 'worked',
      title: 'Staging a verified root on an existing A/B product',
      problem: `The gateway already updates through A/B slots, but its root is ext4, mounted read-write. The new root image will be a **100 MiB** squashfs, verified with dm-verity using **4096-byte** data and hash blocks and SHA-256 (**32-byte** digests). Plan the change so that a mistake costs you one test unit, never a working fleet.`,
      steps: [
        {
          ask: 'What will break first when the root becomes read-only, and how do you find it before verity is involved?',
          md: 'Any service that writes under `/`. Find them with the cheaper, reversible step first: on a test unit, mount the existing root read-only and run the full workload. Each service that fails, or logs a refused write, needs its data moved to `/data` (mounted `noexec,nosuid,nodev`). Repeat until the workload runs clean.',
        },
        {
          ask: 'How large must the hash partition be?',
          md: 'Data blocks: 100 MiB ÷ 4 KiB = **25 600**. Hashes per hash block: 4096 ÷ 32 = **128**. Level 0: 25 600 ÷ 128 = **200** blocks. Level 1: 200 ÷ 128 = 1.56, rounded **up** to **2** blocks. Level 2: **1** block. Total 200 + 2 + 1 = **203** blocks × 4096 = 831 488 bytes, or **812 KiB**. Reserve at least that per slot, and take the exact figure (with its small superblock) from the tool\'s output on the build machine.',
        },
        {
          ask: 'Where does the root hash go, and how do you check that it got there?',
          md: 'Into data the boot chain verifies: the signed kernel image, its signed command line or a signed early-boot filesystem. Trace it on paper from the boot signature to the `veritysetup open` line before you build, so that it is never read from an editable file.',
        },
        {
          ask: 'What must you see on the test unit before anything ships?',
          md: 'Three results: the verified slot boots and runs the workload; one deliberately altered block in the root partition makes the unit fail that slot and recover to the other one; and a normal A/B update to a *new* verified image works, since from now on that is the only way to change the root.',
        },
        {
          ask: 'How do you roll it out?',
          md: 'As an ordinary A/B update to a few of your own units first, with the old slot as the way back, then to the rest once those have run cleanly.',
        },
      ],
      takeaway:
        'Find the writers with a reversible read-only mount before you add verification, size the hash partition with every level rounded up (203 blocks for 100 MiB here), anchor the root hash in signed boot data, and prove both the failure and the recovery on a test unit before a staged rollout.',
    },
    `## A hardening checklist for every image

Work through this list for every image. Each item names the weakness, the control and a way to check it.

**Credentials**
- No default or shared passwords. An account either has a per-device credential set during provisioning or is locked. The *Authentication weaknesses and bypasses* lesson explains why a fleet-wide password is a hard-coded credential. *Check:* audit command 6; compare two units.
- No accounts the product doesn't need. Service users have no password and no login shell.

**Services and tooling**
- Every listening service is required, bound to the narrowest interface, and authenticated. Telnet, FTP and other cleartext, unauthenticated services are removed from the image, not merely disabled.
- Debug tooling is absent from release images: debugger servers, packet capture tools, tracing tools, compilers and interpreters the product doesn't use. Each one makes a foothold more useful to whoever has it. Build development and release images from the same recipe, with the tooling as a separate, excluded package group. *Check:* audit commands 1 and 2 on the release image; search the image for the tool names.

**Serial console**
- A login prompt with real authentication, or no console at all. A UART that drops straight into a root shell is the Linux equivalent of an open debug port.
- The bootloader must not offer an unauthenticated way to change what is booted. A boot prompt where someone can edit the kernel command line (for instance to start a shell in place of init) bypasses every control in this lesson. See *Insecure bootloaders, update paths and exposed debug interfaces*. *Check:* connect to the console on your own unit and try.

**Remote administration**`,
    code(SSHD, 'reviewed', {
      lang: 'sh',
      caption:
        'This is an OpenSSH server configuration fragment, written against the sshd_config manual page and not run here. Dropbear, which is common on small images, has equivalent command-line options documented in its manual.',
      explain: [
        {
          lines: '2',
          md: 'Nobody logs in as root over the network. Administrative work goes through a named account and an explicit privilege step that can be logged.',
        },
        {
          lines: '3-6',
          md: 'These four lines allow key-based authentication only. That leaves no password to guess, to share between units or to find in a manual.',
        },
        { lines: '7', md: 'Only the listed account may log in at all, however many other accounts exist.' },
        {
          lines: '9-10',
          md: 'The device is not a jump host, so the forwarding features the product does not use are switched off.',
        },
      ],
    }),
    {
      t: 'callout',
      kind: 'safe',
      title: 'Changing remote access without locking yourself out',
      md: `A new SSH configuration takes effect for the next login, and a mistake in it (no key installed for the allowed account, the wrong user name in \`AllowUsers\`) can leave a remote unit with no way in.

Install and test the support key for the allowed account before you turn passwords off. Keep your current session open while you restart the server, and confirm that a *new* login works before you close it. Practise on a unit you own with a working serial console or another recovery path, and roll the change out to the fleet as part of an image update with a fallback slot.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'On a test unit you install the `sshd_config` above and restart the server, but the `service` account has no authorised public key yet. What happens on your next SSH login attempt?',
          kind: 'security',
          choices: [
            {
              t: 'It is refused; you need another way in',
              ok: true,
              why: 'Only key authentication is enabled and only `service` may log in, and that account has no key. The configuration is doing exactly what it says, so recovery needs the console or another path.',
            },
            {
              t: 'It falls back to a password, because the account has no key yet',
              why: 'With password and keyboard-interactive authentication switched off, the server offers no password method at all. There is nothing to fall back to.',
            },
            {
              t: 'Root can still log in with a password as an emergency route',
              why: '`PermitRootLogin no` and `AllowUsers service` both exclude root, and passwords are off for every account.',
            },
            {
              t: 'The server refuses to start, so the old configuration stays active',
              why: 'Nothing in the file is invalid, so the server starts and enforces it. That is why the lockout happens.',
            },
          ],
        },
      ],
    },
    `There are two points the configuration file doesn't show.

First, the server's host keys must be generated on each device, at first boot or during provisioning. An image with host keys baked in gives every unit the same identity.

Second, the authorised public key is itself a credential to manage. If one support key opens every device ever shipped, losing it is a fleet-wide incident. The *Key management and secure key storage* lesson applies.

**Kernel**

Kernel hardening is a set of build-time options and run-time settings. There are a lot of them, so it helps to think in groups. At concept level they fall into four. For the detail, the kernel's self-protection documentation and your kernel's configuration help text describe each option and which architectures support it.

- **Make kernel memory harder to abuse:** kernel code and read-only data mapped non-writable, data non-executable, stack protector, address-space layout randomisation where the architecture supports it, hardened copying between user and kernel memory.
- **Remove interfaces:** no raw access to physical memory from user space, no debug filesystem on release builds, no loading of a replacement kernel, no system-request key on the console, no kernel features (filesystems, protocols, drivers) the product doesn't use.
- **Control kernel code:** either build without loadable modules, or require every module to carry a valid signature.
- **Hide information:** restrict the kernel log and kernel addresses to privileged processes.`,
    code(SYSCTL, 'reviewed', {
      lang: 'sh',
      caption:
        'These are run-time kernel settings, written against the kernel sysctl documentation and not run here. Which keys exist depends on the kernel version and configuration, so confirm each one on your target with `sysctl -a`.',
    }),
    `## Verifying the result

Hardening that isn't tested regresses with the next package update. So don't leave the audit as something you did once by hand. Turn the audit into an automated check that runs against every release image, on an emulator or a test unit. It should confirm that:

- the process list contains no unexpected root processes, and the listening-socket list matches an approved list exactly;
- the set-user-ID list, the world-writable list and the installed-package list match approved lists;
- no account has an unlocked default password, and two freshly provisioned units have different SSH host keys;
- from inside each confined service's context, forbidden actions fail: reading another service's files, opening a raw socket, executing a file from the data partition;
- altering one block of the root partition on a test unit causes a verification failure, and the unit recovers to its other slot;
- the serial console and the bootloader prompt refuse unauthenticated use.`,
    {
      t: 'exercise',
      prompt: `A root filesystem image is 256 MiB. dm-verity is configured with 4096-byte data and hash blocks and SHA-256, whose digests are 32 bytes long. How many hash blocks does the complete tree occupy? Work level by level, from the hashes of the data blocks up to the single top block.`,
      hints: [
        'Start with the data. How many 4096-byte data blocks are there in 256 MiB? Each one needs one 32-byte hash.',
        'Next, how many 32-byte hashes fit in one 4096-byte hash block? Divide the number of hashes by that to get the number of blocks in level 0.',
        'Level 1 holds one hash per level-0 block, so divide again. Repeat until a level fits in one block, then add the levels together.',
      ],
      answer: { type: 'number', value: 517, tol: 0, unit: 'blocks' },
      solution: `We work from the bottom of the tree upwards. Each level holds one hash for every block in the level below.

- Data blocks: 256 MiB ÷ 4 KiB = **65 536**. Each needs one hash.
- Hashes per hash block: 4096 ÷ 32 = **128**.
- Level 0: 65 536 ÷ 128 = **512** blocks.
- Level 1: 512 ÷ 128 = **4** blocks.
- Level 2: 4 hashes fit in **1** block. Its hash is the root hash.

Total: 512 + 4 + 1 = **517 blocks**. That's about 2 MiB, or under 1% of the image.

Now look at what it costs to verify one data block: at most three further hash computations, one per level, and usually fewer because upper levels are already cached. That's why a tree is used instead of one hash over the whole image.

(The real on-disk format adds a small superblock and optional salt. The tool reports the exact size.)`,
    },
    {
      t: 'exercise',
      prompt: `You are given the gateway's process list from the start of the lesson and these further facts: the root account has the password printed in the vendor's manual; the root filesystem is ext4, mounted read-write; \`/dev/acme_sensor\` has mode 0666; SSH permits root login with a password. Write the five findings you would fix first, in priority order, each with the control from this lesson that answers it and one test that proves the fix.`,
      hints: [
        'Rank the findings by how little an adversary needs. Which of them require no credentials and no defect at all?',
        'Next, think about what turns a single defect in an exposed service into control of the device.',
        'Then ask what makes a compromise permanent, so that it survives a reboot.',
        'The device node is reachable by every process. Which process needs it? (The next lesson looks at why this one matters so much.)',
      ],
      solution: `Here's one defensible ordering. It runs from the finding that asks least of an adversary to the one that asks most.

1. **Unauthenticated root shell on telnet, and a debugger server on the network.** These need no defect and no credential. *Control:* remove both packages from the release image. *Test:* the listening-socket list matches the approved list; the binaries are absent.
2. **Default root password with SSH root login enabled.** This takes one lookup in a manual. *Control:* lock the root password, per-device credentials from provisioning, key-only SSH for a named account, \`PermitRootLogin no\`. *Test:* password login refused; root login refused; two units have different host keys.
3. **Exposed services running as root** (web interface, cloud agent, sensor daemon). Any defect in one of them is total. *Control:* a user per service, the minimal capability set, a system-call filter and a restricted filesystem view. *Test:* from the web interface's context, reading the agent's credentials fails.
4. **Writable, unverified root filesystem.** Any compromise persists, and offline modification goes undetected. *Control:* read-only root on dm-verity with the root hash in signed boot data; data on a separate \`noexec,nosuid,nodev\` partition. *Test:* a modified block causes a verification failure.
5. **World-accessible device node.** Every process, including a confined one, can talk to a kernel driver. *Control:* mode 0660 with a dedicated group that only the sensor daemon belongs to, set by the device manager's rules; \`PrivateDevices\` for services that need no hardware. *Test:* opening the node as \`webui\` fails.

You can argue for other orders. For example, on a device that's easy to open you might place item 4 above item 3. What matters is that your ranking follows adversary effort and consequence, and that every fix has a test.`,
    },
    `## Harder application: when the configuration file is the way in

The gateway now has confined services, a verified root and a locked console. Here's what's left. Its configuration lives in \`/data/config.json\`, which the web interface writes and which three daemons read at start-up. One of those daemons, the network manager, has to run with elevated capabilities, and it passes two of the configuration values to a helper script.

An adversary can't change the root filesystem. Your first task is to describe, at mechanism level, how they might still turn *write access to the data partition* (obtained through a compromised web interface, or by rewriting the storage offline) into code execution with the network manager's privileges.

Then design the defence in layers:

- what the network manager validates, and how;
- whether the configuration should be authenticated, and with which key held where;
- what the helper script must never do with configuration values;
- which of the per-service restrictions from this lesson would limit the damage if the validation is wrong.

Finally, state which of your measures also protects against the offline adversary and which only against the online one.`,
    {
      t: 'refs',
      items: [
        {
          title: 'The Linux kernel documentation: dm-verity',
          url: 'https://docs.kernel.org/admin-guide/device-mapper/verity.html',
          note: 'Hash tree construction, table parameters, behaviour on corruption, root hash signature option.',
        },
        {
          title: 'The Linux kernel documentation: Seccomp BPF',
          url: 'https://docs.kernel.org/userspace-api/seccomp_filter.html',
        },
        {
          title: 'The Linux kernel documentation: Linux Security Module usage (SELinux, AppArmor)',
          url: 'https://docs.kernel.org/admin-guide/LSM/index.html',
        },
        {
          title: 'The Linux kernel documentation: kernel self-protection',
          url: 'https://docs.kernel.org/security/self-protection.html',
          note: 'The reasoning behind the kernel hardening option groups.',
        },
        {
          title: 'Linux man-pages: capabilities(7)',
          url: 'https://man7.org/linux/man-pages/man7/capabilities.7.html',
          note: 'See also namespaces(7) and credentials(7).',
        },
        {
          title: 'systemd.exec: execution environment configuration',
          url: 'https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html',
          note: 'Every sandboxing directive used in this lesson.',
        },
        { title: 'OpenSSH manual pages', url: 'https://www.openssh.com/manual.html', note: 'sshd_config.' },
        {
          title: 'CWE-250: Execution with Unnecessary Privileges',
          url: 'https://cwe.mitre.org/data/definitions/250.html',
        },
        {
          title: 'CWE-732: Incorrect Permission Assignment for Critical Resource',
          url: 'https://cwe.mitre.org/data/definitions/732.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'What does an MMU give a Linux process that an MPU-based RTOS task does not have?',
      kind: 'arch',
      choices: [
        {
          t: 'Its own virtual address space, translated through page tables',
          ok: true,
          why: 'Each process sees only the pages mapped for it, at addresses private to it. An MPU works differently: it restricts access to regions of one shared set of addresses.',
        },
        {
          t: 'A higher processor privilege level, because processes run in kernel mode while RTOS tasks run in thread mode',
          why: 'Processes run in user mode, which is the least privileged level. Only the kernel runs at the higher level, and it owns the page tables.',
        },
        {
          t: 'Faster context switches, because page tables remove the need to save registers when changing process',
          why: 'Registers are saved in both systems. Changing address space adds work on top of that, such as switching page tables, so it is usually slower.',
        },
        {
          t: 'Protection against buffer overflows inside the process, because the MMU checks the bounds of every array',
          why: "The MMU works on whole pages and knows nothing about C objects. If an overflow stays within the process's own writable pages, the MMU does not detect it.",
        },
      ],
    },
    {
      q: "An embedded Linux image runs its MQTT client, web server and update daemon as root. Why is this worse than three bugs' worth of risk?",
      kind: 'security',
      choices: [
        {
          t: 'A defect in any one service yields control of all three and of the system',
          ok: true,
          why: 'Root bypasses file permissions and can inspect or signal any process. So the process boundaries between the services are still there, but they no longer limit anything.',
        },
        {
          t: 'Root processes are scheduled at real-time priority, so a compromised service can starve the watchdog daemon',
          why: 'Scheduling class and priority are set separately from user identity. By default a root process is scheduled like any other.',
        },
        {
          t: 'The kernel disables address-space separation between processes that share the same user ID, to save memory',
          why: 'Every process has its own page tables, whatever its user ID. The exposure comes from what root is permitted to do, and shared memory plays no part.',
        },
        {
          t: 'Services running as root cannot be updated, because the package manager refuses to replace files that root has open',
          why: 'Updating has nothing to do with the identity services run as. And image-based updates replace the whole filesystem regardless.',
        },
      ],
    },
    {
      q: 'A service needs to listen on TCP port 443 and has no other privileged requirement. Which arrangement follows least privilege?',
      kind: 'concept',
      choices: [
        {
          t: 'Its own user, with `CAP_NET_BIND_SERVICE` as its only capability',
          ok: true,
          why: 'That single capability covers binding to a port below 1024, which is all the service needs. Everything else root could do stays out of reach.',
        },
        {
          t: 'Start as root and keep root, since binding low ports is reserved for root by the kernel and cannot be delegated',
          why: 'The kernel implements that reservation as one capability, and a capability can be granted on its own to a non-root process.',
        },
        {
          t: 'Its own user, with `CAP_SYS_ADMIN`, because administrative capabilities include the right to bind any port',
          why: 'That capability covers a very broad set of administrative operations and is close to full root. It grants far more than the stated need.',
        },
        {
          t: 'Run as root inside a seccomp filter that blocks `bind`, so that the port cannot be taken over by other programs',
          why: 'Blocking the call would stop the service itself from listening. And the process would still hold every other root privilege.',
        },
      ],
    },
    {
      q: 'What is the purpose of a seccomp filter on a network daemon?',
      kind: 'security',
      choices: [
        {
          t: 'To limit which kernel system calls the process can reach if it is taken over',
          ok: true,
          why: 'The filter removes the system calls the daemon never needed from what hijacked code can invoke. That cuts the amount of kernel code exposed to it.',
        },
        {
          t: "To encrypt the daemon's network traffic at the socket layer, so that the kernel never sees the plaintext",
          why: 'Seccomp filters system-call numbers and arguments, and does nothing to the data. Protecting traffic is the job of a protocol such as TLS inside the application.',
        },
        {
          t: "To stop other users' processes from sending signals to the daemon or attaching a debugger to it",
          why: 'Those restrictions come from user identities and from the kernel settings that govern tracing. A seccomp filter constrains the process that installs it, and nobody else.',
        },
        {
          t: "To verify the daemon's executable against a hash before it starts, as dm-verity does for whole partitions",
          why: 'Seccomp acts on a running process and knows nothing about where its code came from. Whether the executable is intact is a question for the storage layer.',
        },
      ],
    },
    {
      q: 'A design mounts the root filesystem read-only and stores the dm-verity root hash in an unsigned text file on the boot partition. What is the weakness?',
      kind: 'security',
      choices: [
        {
          t: 'Whoever can rewrite the filesystem can also replace the hash to match',
          ok: true,
          why: 'The tree only proves that the data matches the root hash. If the root hash is not anchored in something the boot chain verified, a forgery that is consistent with its own hash is accepted.',
        },
        {
          t: 'dm-verity cannot be used on read-only filesystems, because it needs to write updated hashes after each boot',
          why: 'dm-verity is designed for read-only data. The hashes are computed once, when the image is built, and never change in the field.',
        },
        {
          t: 'A text file is too slow to parse during boot, so the kernel will time out before the root filesystem is mounted',
          why: 'Reading a few dozen bytes takes no meaningful time. Think about who is able to change those bytes.',
        },
        {
          t: 'The root hash reveals the contents of the filesystem to anyone who reads the boot partition',
          why: 'A cryptographic hash does not disclose its input, and in this design the filesystem contents are not secret anyway. What is at stake is integrity.',
        },
      ],
    },
    {
      q: 'With dm-verity correctly anchored, which of these can an adversary with run-time root still do?',
      kind: 'concept',
      choices: [
        {
          t: 'Modify files on the writable data partition that services read at start-up',
          ok: true,
          why: "Verity covers the verified partition and nothing else. Writable storage stays under the adversary's control, so whatever parses it must treat it as untrusted input.",
        },
        {
          t: 'Replace a system binary on the root partition so that the new version runs after the next reboot',
          why: 'The changed blocks fail verification when they are read, so the replaced binary is never executed.',
        },
        {
          t: 'Recompute the hash tree after editing the root partition, so that verification succeeds with the original root hash',
          why: 'A different tree produces a different root hash. To match the original, the adversary would have to find a collision in the hash function.',
        },
        {
          t: 'Remount the verity-mapped device read-write and edit files in place through the normal filesystem',
          why: 'The mapped device has no write path at the block layer, so a read-write mount of it cannot succeed.',
        },
      ],
    },
    {
      q: 'How does mandatory access control differ from ordinary Unix file permissions?',
      kind: 'concept',
      choices: [
        {
          t: 'A central policy is enforced on every process, including those running as root',
          ok: true,
          why: 'The owner of a file cannot loosen the policy. And a root process confined by it is still refused anything the policy does not allow.',
        },
        {
          t: 'It replaces user IDs with passwords, so that each file access prompts for authentication',
          why: 'No authentication prompt is involved. The kernel makes each decision from labels or profiles and a loaded policy.',
        },
        {
          t: 'It applies only to network connections, whereas file permissions apply only to local storage',
          why: 'Policies cover files, devices, sockets, capabilities and more. They add to the permission checks, and they do not divide the system between network and storage.',
        },
        {
          t: 'It is enforced by each application on itself, whereas file permissions are enforced by the kernel',
          why: 'The kernel does the enforcing in both cases. If programs applied a policy to themselves, hijacked code could skip it.',
        },
      ],
    },
  ],
} satisfies Lesson;
