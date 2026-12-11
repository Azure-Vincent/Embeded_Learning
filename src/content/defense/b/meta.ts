// Skills, glossary, troubleshooting and references for Defense in Depth part B (embedded operating system security).

import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../../core/types.ts';

export const skills: Skill[] = [
  {
    id: 'def-b-partition-domains',
    name: 'Partition an RTOS firmware into privilege domains and decide which task may touch which memory region',
    track: 'security',
  },
  {
    id: 'def-b-syscall-validate',
    name: 'Validate every pointer, length and handle that an unprivileged caller passes across a system-call boundary',
    track: 'security',
  },
  {
    id: 'def-b-stack-protect',
    name: 'Choose a stack overflow detection method for an RTOS task and state what each method misses',
    track: 'security',
  },
  {
    id: 'def-b-linux-audit',
    name: 'Audit an embedded Linux image for root services, weak permissions, default credentials and leftover debug tooling',
    track: 'security',
  },
  {
    id: 'def-b-service-sandbox',
    name: 'Confine a Linux service with a dedicated user, a minimal capability set, a system-call filter and filesystem restrictions',
    track: 'security',
  },
  {
    id: 'def-b-verity-chain',
    name: 'Explain how a read-only, dm-verity protected root filesystem extends the chain of trust and what it leaves uncovered',
    track: 'security',
  },
  {
    id: 'def-b-driver-review',
    name: 'Review a driver-style handler for unchecked indices, lengths, user pointers and missing authorisation, and fix it',
    track: 'security',
  },
  {
    id: 'def-b-privesc-map',
    name: 'Map the privilege-escalation paths on a device and name the control and the test that closes each',
    track: 'security',
  },
  {
    id: 'def-b-kernel-maintenance',
    name: 'Plan how the kernel of a long-lived product will keep receiving security fixes',
    track: 'security',
  },
];

export const glossary: GlossaryTerm[] = [
  {
    term: 'System call',
    def: 'The controlled entry point through which less privileged code asks the kernel for a service. The processor switches privilege level through an exception (SVC on Cortex-M, a trap instruction on application processors); the kernel must treat every argument as untrusted input.',
  },
  {
    term: 'Confused deputy',
    def: "Privileged code that is tricked into using its own authority on behalf of a less privileged caller, for example a kernel service that writes to whatever address a task hands it. Prevented by checking each request against the *caller's* permissions.",
  },
  {
    term: 'Guard region',
    def: 'A small range of memory with no access permissions placed at the limit of a stack (by an MPU region or an unmapped MMU page). A stack that grows into it faults at once, before it can overwrite a neighbour.',
  },
  {
    term: 'MMU',
    def: 'Memory management unit. Hardware in application processors that translates the virtual addresses a program uses into physical addresses through page tables, and enforces per-page permissions. It gives every process its own address space; an MPU only restricts access within one address space.',
  },
  {
    term: 'Linux capability',
    def: 'One of several dozen separate privileges into which Linux divides the power of the root user, such as `CAP_NET_BIND_SERVICE` (bind to ports below 1024) or `CAP_SYS_MODULE` (load kernel modules). A process can hold a few of them without being root.',
  },
  {
    term: 'Seccomp',
    def: 'A Linux kernel facility with which a process installs a filter that restricts which system calls it, and its children, may make from then on. The filter cannot be removed once installed.',
  },
  {
    term: 'Mandatory access control',
    def: "Access control decided by a system-wide policy that ordinary users and even root-owned processes cannot override, as opposed to discretionary access control where a file's owner sets its permissions. SELinux and AppArmor are the common Linux implementations.",
  },
  {
    term: 'dm-verity',
    def: 'A Linux device-mapper target that presents a read-only block device and checks every block read from it against a tree of hashes. Trust reduces to one root hash, which the verified boot chain must protect.',
  },
  {
    term: 'Setuid program',
    def: "An executable file with the set-user-ID permission bit. It runs with the identity of the file's owner, usually root, whoever starts it. Each one is a piece of privileged code that any local user can feed input to.",
  },
  {
    term: 'ioctl',
    def: "The Unix system call for device-specific operations that do not fit read and write. The caller passes a command number and one argument, often a pointer to a structure; the driver's handler must validate both.",
  },
  {
    term: 'Privilege escalation',
    def: "Gaining more authority than was granted: from an unprivileged task or user to root or kernel (vertical), or to another user's resources at the same level (horizontal). It needs a foothold plus a flaw in something more privileged.",
  },
  {
    term: 'Least privilege',
    def: 'Giving each component only the access its function requires, for only as long as it requires it, so that a defect in the component is limited to what that access allows.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'A task takes a memory-management fault as soon as it is made unprivileged',
    area: 'RTOS isolation',
    causes:
      "The task touches something outside its regions: a global that lives in kernel or another task's data, a peripheral register, or a library buffer the linker placed elsewhere. This is the isolation working.",
    fix: "Read the faulting address from the fault status registers, find the symbol in the map file, and decide deliberately: move the data into the task's region, pass it through a queue, or give the task a narrowly sized extra region. Do not make the task privileged to silence the fault.",
  },
  {
    symptom: "Stack overflow hook never fires although a task's stack is clearly being exceeded",
    area: 'RTOS isolation',
    causes:
      'Software checks run at the context switch and look only at the stack pointer or the last few bytes of the stack. A large local array can jump past the checked bytes, and corruption can crash the system before the next switch.',
    fix: 'Add a hardware guard region or stack-limit register so the overflow faults immediately, and size the stack from the measured high-water mark plus margin.',
  },
  {
    symptom: 'Root filesystem mounted read-only, but a rebooted device still runs a modified start-up script',
    area: 'Embedded Linux',
    causes:
      'Read-only is a mount option, not a guarantee: the script lives on a writable overlay or data partition, or the partition was rewritten offline and nothing checks its contents at boot.',
    fix: 'Keep everything that executes on a dm-verity protected partition whose root hash is covered by verified boot. Mount writable partitions `noexec,nosuid,nodev` and treat their contents as untrusted input.',
  },
  {
    symptom: 'A service fails with "Operation not permitted" after being moved from root to its own user',
    area: 'Embedded Linux',
    causes:
      'It relied on a root-only operation: binding a low port, opening a device node, writing under `/etc` or `/var`.',
    fix: 'Find the specific operation (the error path, `strace` on a development build) and grant only that: one capability, group ownership of one device node, one writable directory. Do not return the service to root.',
  },
  {
    symptom: 'Device node appears with mode 0666 or owned by root after every boot, whatever was set by hand',
    area: 'Drivers',
    causes:
      'Nodes under `/dev` are created at run time by the kernel and the device manager; a manual `chmod` does not persist.',
    fix: "Set owner, group and mode in a udev or mdev rule (or in the driver's registration), and add a boot-time test that checks the mode of each node.",
  },
  {
    symptom: 'A vendor kernel module stops building when the kernel is updated to a newer stable release series',
    area: 'Kernel maintenance',
    causes:
      'The kernel does not keep its internal driver interfaces stable between versions, so out-of-tree code must be ported.',
    fix: 'Stay on point releases of one long-term series for fixes, budget porting work for series changes, and prefer hardware whose drivers are maintained upstream.',
  },
];

export const refs: Reference[] = [
  {
    org: 'FreeRTOS',
    title: 'FreeRTOS documentation (memory protection unit support, stack overflow detection, configuration)',
    url: 'https://www.freertos.org/Documentation/',
    note: 'See the MPU support pages for xTaskCreateRestricted, TaskParameters_t and the MPU-port configuration constants.',
  },
  {
    org: 'FreeRTOS',
    title: 'FreeRTOS-Kernel source: include/mpu_wrappers.h, include/task.h and portable/ MPU ports',
    url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel',
    note: 'The authoritative definition of the MPU ports for the kernel version you build.',
  },
  {
    org: 'Zephyr Project',
    title: 'Zephyr documentation: User Mode (kernel objects, system calls, memory domains)',
    url: 'https://docs.zephyrproject.org/latest/kernel/usermode/index.html',
  },
  {
    org: 'Zephyr Project',
    title: 'Zephyr documentation: Security (overview, hardening tool, secure coding)',
    url: 'https://docs.zephyrproject.org/latest/security/index.html',
  },
  {
    org: 'Arm',
    title:
      'Arm developer documentation: ARMv7-M and ARMv8-M Architecture Reference Manuals (privilege levels, SVC, MPU, stack limit registers)',
    url: 'https://developer.arm.com/documentation',
    note: 'Search by manual title. Not load-tested from this environment.',
  },
  {
    org: 'kernel.org',
    title: 'The Linux kernel documentation',
    url: 'https://docs.kernel.org/',
    note: 'Entry point for the admin guide, security documentation and driver API.',
  },
  {
    org: 'kernel.org',
    title: 'dm-verity (device-mapper verity target)',
    url: 'https://docs.kernel.org/admin-guide/device-mapper/verity.html',
  },
  {
    org: 'kernel.org',
    title: 'Seccomp BPF (SECure COMPuting with filters)',
    url: 'https://docs.kernel.org/userspace-api/seccomp_filter.html',
  },
  {
    org: 'kernel.org',
    title: 'Linux Security Module usage (SELinux, AppArmor and others)',
    url: 'https://docs.kernel.org/admin-guide/LSM/index.html',
  },
  { org: 'kernel.org', title: 'Kernel self-protection', url: 'https://docs.kernel.org/security/self-protection.html' },
  {
    org: 'kernel.org',
    title: 'The Linux kernel driver interface (why in-kernel interfaces are not stable)',
    url: 'https://docs.kernel.org/process/stable-api-nonsense.html',
  },
  {
    org: 'kernel.org',
    title: 'Active kernel releases (mainline, stable and longterm)',
    url: 'https://www.kernel.org/category/releases.html',
  },
  {
    org: 'Linux man-pages',
    title: 'capabilities(7), namespaces(7), credentials(7)',
    url: 'https://man7.org/linux/man-pages/man7/capabilities.7.html',
  },
  {
    org: 'systemd',
    title: 'systemd.exec: execution environment configuration (sandboxing directives)',
    url: 'https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html',
  },
  { org: 'OpenSSH', title: 'OpenSSH manual pages (sshd_config)', url: 'https://www.openssh.com/manual.html' },
  {
    org: 'MITRE',
    title: 'CWE-250: Execution with Unnecessary Privileges',
    url: 'https://cwe.mitre.org/data/definitions/250.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-269: Improper Privilege Management',
    url: 'https://cwe.mitre.org/data/definitions/269.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-732: Incorrect Permission Assignment for Critical Resource',
    url: 'https://cwe.mitre.org/data/definitions/732.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-782: Exposed IOCTL with Insufficient Access Control',
    url: 'https://cwe.mitre.org/data/definitions/782.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-129: Improper Validation of Array Index',
    url: 'https://cwe.mitre.org/data/definitions/129.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-367: Time-of-check Time-of-use (TOCTOU) Race Condition',
    url: 'https://cwe.mitre.org/data/definitions/367.html',
  },
  { org: 'MITRE', title: 'CWE-862: Missing Authorization', url: 'https://cwe.mitre.org/data/definitions/862.html' },
  { org: 'MITRE', title: 'EMB3D threat model for embedded devices', url: 'https://emb3d.mitre.org/' },
];
