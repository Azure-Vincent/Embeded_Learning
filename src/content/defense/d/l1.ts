import { C, PAPER } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const SBOM_SKETCH = C`
{
  "bomFormat": "CycloneDX",
  "specVersion": "1.5",
  "metadata": {
    "timestamp": "2026-03-02T09:14:00Z",
    "component": { "type": "firmware", "name": "skylark-fc", "version": "3.2.0" }
  },
  "components": [
    {
      "type": "library",
      "name": "examplertos-kernel",
      "version": "10.4.2",
      "supplier": { "name": "Example RTOS Project" },
      "purl": "pkg:github/example/examplertos-kernel@10.4.2",
      "hashes": [ { "alg": "SHA-256", "content": "<64 hex digits of the source archive>" } ]
    },
    {
      "type": "firmware",
      "name": "radio-coprocessor-blob",
      "version": "2.4.1",
      "supplier": { "name": "Example Radio Vendor" },
      "hashes": [ { "alg": "SHA-256", "content": "<64 hex digits of the binary>" } ]
    }
  ],
  "dependencies": [
    { "ref": "skylark-fc", "dependsOn": [ "examplertos-kernel", "radio-coprocessor-blob" ] }
  ]
}
`;

const FETCH_VERIFY = C`
# deps.lock is committed to the repository and changed only through code review.
# One line per fetched artefact:  <sha256>  <file name>
#   <64 hex digits>  examplertos-kernel-10.4.2.tar.gz
#   <64 hex digits>  radio-coprocessor-2.4.1.bin

set -eu                                    # stop at the first failing command

curl --fail --location --output third_party/examplertos-kernel-10.4.2.tar.gz \
     "https://downloads.example.org/examplertos-kernel-10.4.2.tar.gz"

# Recompute the digest of what actually arrived and compare with the committed one.
# sha256sum exits non-zero on any mismatch, and set -e then stops the build.
( cd third_party && sha256sum --check --strict ../deps.lock )

# Git dependencies are pinned by full commit hash, never by branch or tag name:
git -C third_party/bootloader fetch origin
git -C third_party/bootloader checkout --detach 4f1c9e0a7b3d5e6f8091a2b3c4d5e6f708192a3b
`;

export default {
  id: 'def-d-dependencies',
  title: 'Third-party components and provenance',
  minutes: 65,
  summary:
    "Most of a firmware image is code you didn't write, running on parts you didn't make. This lesson shows you how to find out what's in it, where each piece came from, and whether what arrived is what was sent.",
  skills: ['def-d-component-inventory', 'def-d-pin-verify', 'def-d-hw-provenance'],
  blocks: [
    `## What the supply chain is and why it needs an inventory

Think about everything in a shipped unit that your team didn't write or make: SDKs, an RTOS, middleware, libraries, the toolchain, prebuilt binaries and the electronic parts. All of that together is the product's **supply chain**. It's a large share of the product, because most of a firmware image is third-party code.

**Supply chain security** means knowing which components are in each release, in which version, from which source, and who is responsible for each one. You need to know that so a published flaw can be matched to the product and fixed. If the product contains components nobody can identify, you can't assess it when an advisory appears.

Let's see how that plays out with a fictional flight-controller image. It's 310 KB, and the team that ships it wrote about 40 KB of that. A supplier publishes an advisory: every version of its TCP/IP stack before a certain release mishandles one option field in a received packet. The product uses that stack. To respond to the advisory, the team needs three answers, in this order:

1. Which version is in the image that customers are flying today?
2. Is the affected code compiled in?
3. Who on the team is responsible for that component?

On many projects none of the three is known. The stack arrived inside a vendor SDK zip that was unpacked into the source tree four years ago, the directory has no version file, and the engineer who added it has left. The advisory might be critical or it might be irrelevant, and the team can't tell which.

Notice that the team made no coding error here. The weakness is that the product contains components nobody can identify.

## What an image is made of

The **Security lifecycle** lesson in Embedded Security listed "SBOM generated" as one line on a release checklist. This section describes what stands behind that line. We'll start with what a typical microcontroller image contains:

| Layer | Examples | How it usually arrives |
|---|---|---|
| Your application | control loops, protocol handlers | your repository |
| Vendor SDK and HAL | peripheral drivers, startup code, linker scripts | zip from a vendor portal, an IDE package manager, or a git repository |
| RTOS kernel | scheduler, queues, timers | git submodule or bundled in the SDK |
| Middleware | TCP/IP stack, USB stack, file system, parsers | bundled in the SDK or fetched separately |
| Cryptographic library | TLS, hashes, signatures | git, or a copy inside the SDK |
| Bootloader | first- and second-stage loaders | separate project, sometimes prebuilt |
| Compiler runtime and C library | integer division helpers, \`memcpy\`, \`printf\` | linked from the toolchain installation, invisibly |
| Binary blobs | radio stacks, calibration code, co-processor firmware | prebuilt, no source, vendor licence |

Two rows in that table are worth a closer look because they're so often missed.

The first is the **compiler runtime and C library**. They never appear in your source tree. The linker pulls them from wherever the toolchain is installed, so two developers with different toolchain versions ship different \`memcpy\` implementations.

The second is the [[Binary blob]]: code that comes with no source available to you. You can't review it, rebuild it or patch it. All you can do is identify it by its hash and trust the supplier.

There's one more way code gets in without you choosing it. Your components have dependencies of their own, and a component that your component depends on is called a **transitive dependency**. For example, the SDK contains a TCP/IP stack, which contains its own copy of a compression routine. You chose one thing and received three.`,
    {
      t: 'ascii',
      caption:
        'Illustrative proportions of the fictional 310 KB image. The team wrote and reviews only the 40 KB app slice. You can measure your own image with the linker map file (the **Compilation, linking and the tools that inspect the result** lesson in Firmware Engineering shows how).',
      text: `  0 KB                                                              310 KB
  |-- app --|---- vendor SDK + HAL ----|- RTOS -|--- TCP/IP + TLS ---|-libc-|- radio blob -|
  |   40    |           85             |   25   |         95         |  20  |      45      |
   ^^^^^^^^^
   written and reviewed by the team: about 13 %`,
    },
    `## What can go wrong

There are five ways a third-party component can hurt you. Each one works by a different mechanism, so each needs a different control, and you need to be able to tell them apart.

### 1. A known-vulnerable version shipped for years

The component was fine when it was added. Later a flaw was found and fixed upstream. The product never took the fix, because nobody was watching that component, or nobody knew it was there.

No adversary had to do anything clever for this to become a problem. The flaw is public, and often the fix is too, and a public fix shows anyone where to look. The weakness comes from a missing inventory and a missing owner.

### 2. An abandoned component

The upstream project stopped. When the next flaw is reported there will be no fix, and often no advisory either, because nobody is left to write one.

You can check for the signs: the date of the last release, whether reported issues receive answers, and whether the maintainer has announced end of support. An abandoned component isn't automatically dangerous. But from now on *you* are its maintainer, whether you planned for that or not.

### 3. A tampered download

The bytes that arrive aren't the bytes the author published. This can happen in transit, on a mirror, on a compromised download server, or in a cache on your own build machine.

Doesn't HTTPS take care of this? Only partly. Transport encryption (HTTPS) protects the journey from that server to you. It says nothing about whether the server itself is serving the right file.

### 4. A malicious dependency or build tool

In the previous case, good bytes were swapped on the way to you. Here the published bytes themselves are hostile. All of the following mechanisms have been observed in public package ecosystems:

- **Lookalike names.** Someone publishes a package under a name one keystroke away from a popular one, and waits for a typing error in someone's build script.
- **Name collisions between sources.** A build is configured to search both an internal and a public package index. Someone publishes a public package with the same name as the internal one and a higher version number, and the resolver prefers it.
- **Compromised maintainer.** A legitimate project's release account or signing key is taken over, or a new maintainer who earned trust over time inserts a back door. The release is authentic by every signature check and still hostile.
- **Compromised build tool.** The tool that turns source into binary is altered: a compiler, a code generator, or the script that packs and signs the image. Source review can't see this, because the source is clean. This is why the build environment is itself a component (the next lesson returns to it).

Firmware projects are exposed to this mainly through their *host-side* tooling, meaning the programs that run on the build machine and never on the device. The C code may be pinned and reviewed while the Python script that builds the update package installs whatever versions the package index offers that day.

### 5. Counterfeit or remarked hardware

The supply chain also includes hardware. A part you receive may be:

- a **remarked** device (a cheaper or lower-grade part with its markings sanded off and reprinted),
- a **recycled** part pulled from scrap boards and sold as new,
- a clone, or
- a genuine part that failed the manufacturer's test and left through the back door.

The consequences range from early failure outside the temperature range to a secure element that isn't one. The usual entry point is a shortage: the authorised channel has a forty-week lead time and a broker has stock today.`,
    {
      t: 'predict',
      q: 'A build script runs `git clone https://git.example.org/cryptolib` and builds whatever the default branch contains. The connection uses HTTPS with certificate checking. Which of the five failures does the HTTPS connection prevent?',
      choices: [
        {
          t: 'Only modification in transit between that server and the build machine',
          ok: true,
          why: "TLS tells you which server you're talking to and protects the bytes on the wire. It can't guarantee anything about what the server chooses to send, or about which commit the branch points to today.",
        },
        {
          t: 'Tampering of any kind, because the certificate proves the code is authentic',
          why: 'A certificate identifies the server you connected to. It says nothing about the files that server stores, and whoever controls the server, or has compromised it, could have replaced them.',
        },
        {
          t: 'A malicious maintainer, because HTTPS would reject a commit that was not reviewed',
          why: 'Transport security knows nothing about commits or reviews. If an authorised account pushes a hostile commit, it travels over the same protected connection as any other commit.',
        },
        {
          t: 'Shipping a known-vulnerable version, because the build always gets the newest code',
          why: "The newest code is also unreviewed and unreleased code, and it's different on each build. That swaps one problem for another: no two builds contain the same thing.",
        },
      ],
      reveal:
        "The script has two separate defects. First, it doesn't *pin*: the branch name is a moving pointer, so the input changes without any change in your repository. Second, it doesn't *verify*: nothing compares what arrived with a value you recorded when you last reviewed it. The rest of this lesson fixes both.",
    },
    {
      t: 'check',
      questions: [
        {
          q: "The Python package that your image-packing script installs gets a new release. It was published from the project's real account after someone took that account over, and its signature checks out. Which of the five failures is this?",
          kind: 'security',
          choices: [
            {
              t: 'A tampered download',
              why: 'Tampering means the bytes that arrive differ from the bytes the author published. Here the bytes arrived exactly as published, so a digest or signature check passes.',
            },
            {
              t: 'A malicious dependency',
              ok: true,
              why: 'The published bytes themselves are hostile, and the release is authentic by every signature check. That is the compromised-maintainer case of failure 4, reaching the firmware through host-side tooling.',
            },
            {
              t: 'An abandoned component',
              why: 'An abandoned project has nobody left to publish anything. This project is active; what went wrong is who controlled the release.',
            },
            {
              t: 'A known-vulnerable version',
              why: 'That failure is an old, publicly fixed flaw that you never took. This release is new, and the problem was put into it on purpose.',
            },
          ],
        },
      ],
    },
    `## The software bill of materials

The first failure came down to a missing inventory, so that's where we start. The inventory has a standard form. An [[SBOM]] (software bill of materials) is a machine-readable inventory of the components in one specific build.

What should it record about each component? The US NTIA's "minimum elements" document is a useful baseline. It asks for these fields per component: supplier name, component name, version, other unique identifiers, the dependency relationship (what includes what), the author of the SBOM data, and a timestamp.

Two formats dominate. You don't need their details to get started. It's enough to know what each one is, and that tools convert between them:

- **SPDX** (System Package Data Exchange) is a Linux Foundation project that is also published as an ISO/IEC standard. It began as a way to exchange licence information, and it describes packages, files and the relationships between them.
- **CycloneDX** is an OWASP project that is also published as an Ecma standard. It began with security use in mind, and it describes components, services, dependencies and vulnerabilities.

Both formats let a component carry a **package URL** (purl). That's a compact identifier of the form *type/namespace/name@version* that vulnerability databases can match against. Both can also carry cryptographic hashes of the component.`,
    {
      t: 'code',
      lang: 'json',
      status: 'pseudo',
      code: SBOM_SKETCH,
      caption:
        "An abridged sketch in the shape of a CycloneDX JSON document for a fictional product. The field names follow the CycloneDX specification, but this fragment was written by hand and hasn't been validated against the schema. Generate real SBOMs with a tool, and check them with the validator the project publishes.",
      explain: [
        {
          lines: '4-7',
          md: 'The SBOM describes one build of one product. If you ship a different version, or the same version built with a different configuration, that build needs its own document.',
        },
        {
          lines: '9-16',
          md: 'This is a source component, and it is identified three ways: by name and version, by a package URL that a vulnerability feed can match, and by a hash that ties the entry to exact bytes.',
        },
        {
          lines: '17-23',
          md: "This is a binary blob. It has no package URL because no public package exists, so the hash is the only identity it has. What's inside it is invisible to you and to the SBOM.",
        },
        {
          lines: '25-27',
          md: 'This is the dependency graph. Real documents go several levels deep, and that depth is how a transitive dependency becomes visible.',
        },
      ],
    },
    `### What an SBOM does not tell you

An SBOM is an inventory, and an inventory only lists things. Treat it as the input to analysis, and be clear with yourself about what it leaves out:

- **Whether the vulnerable code is present in the binary.** The list says the stack is included. It doesn't say that IPv6 was configured out and the linker discarded the affected function.
- **Whether the code is reachable or exploitable** in your configuration. Answering that takes triage (lesson 3 of this part).
- **Whether the component is any good.** A perfectly listed component can be badly written.
- **What is inside a blob**, unless its supplier gives you an SBOM of their own.
- **Copies that tools can't see.** A scanner that reads package manifests finds nothing for a single \`.c\` file pasted from elsewhere, or for a library whose directory was renamed. For C firmware, an SBOM built only by scanning is usually incomplete. It has to be driven by the build system, which knows what was really compiled and linked.
- **That the shipped binary matches the list.** That's a claim about the build process, which is why [[Provenance]] and the [[Reproducible build]] matter.

That last point needs a term of its own. [[Provenance]] is verifiable information about where an artefact came from and how it was produced: which source revision, which builder, which inputs. It's the second half of the picture. An SBOM says *what is in it*, and provenance says *how it came to be*. The SLSA framework (see the references) defines levels of assurance for build provenance.

## Pinning and verifying

Go back to the build script in the prediction above. It had two defects, and they match two words that are often confused:

- [[Version pinning]] fixes *which* input the build uses, so that the input changes only when someone changes the repository. It gives you repeatability and a place for review.
- **Verification** checks that the bytes you received are the bytes you pinned. It gives you integrity.

You need both. A pin without verification trusts the download. Verification without a pin has nothing fixed to compare against.

### What counts as a pin

In git you can refer to a version in three ways, and only one of them is a pin.

A branch name is a pointer that moves with every push. A tag is also a pointer. By convention nobody moves it, but the person who controls the repository can.

A full commit hash is different, because it names content. It's computed over the commit's tree and history, so it can't be made to refer to different files without a hash collision. (Git historically uses SHA-1 for this, and newer repository formats support SHA-256. Check what your hosting supports.)

Not everything comes from git, so the other kinds of input need their own pins:

- For archives and blobs, the pin is a SHA-256 digest recorded in your repository.
- For host-side package managers, the pin is a **lockfile**: a generated file listing the exact version and digest of every direct and transitive package.`,
    {
      t: 'code',
      lang: 'sh',
      status: 'reviewed',
      code: FETCH_VERIFY,
      caption:
        "A fetch step that pins and verifies. The URL, file names and commit hash are placeholders. This script hasn't been run here. Adapt it to your build system, and test the failure path by corrupting one byte of a downloaded file.",
      explain: [
        {
          lines: '1-4',
          md: 'The expected digests live in your repository. That means changing one shows up as a diff someone can review, and that review is the moment a human decides to trust a new version.',
        },
        {
          lines: '8-9',
          md: "`--fail` makes an HTTP error count as a failure. Without it, an error page would be saved under the archive name, and you'd get a confusing hash mismatch from the next step.",
        },
        {
          lines: '13',
          md: 'The comparison is against the committed file. It is not against a digest downloaded from the same server as the archive, and the callout below explains why that matters.',
        },
        {
          lines: '16-17',
          md: 'This is a detached checkout of a full hash. If the upstream branch moves or someone re-points a tag, this build is unaffected.',
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Verifying against a hash from the same place as the file',
      md: `Suppose a script downloads \`lib.tar.gz\` and \`lib.tar.gz.sha256\` from the same server and compares them. That detects a corrupted transfer. It doesn't detect tampering, because whoever can replace the archive can replace the digest next to it.

The reference value has to reach you by a path the adversary doesn't control. That can be your own repository (recorded when you reviewed that version), or a signature made with a key whose public half you obtained and pinned earlier.

The same reasoning applies to signatures. If you check a signature against a public key fetched in the same step, you've proved nothing.`,
    },
    {
      t: 'figure',
      caption:
        'Where the reference value comes from decides what the check can detect. On the left, whoever controls the server controls both files. On the right, the digest arrives by a path the server cannot change.',
      svg: `<svg viewBox="0 0 680 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="dfd-l1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  <text x="170" y="26" text-anchor="middle" font-weight="600">Reference from the same server</text>
  <rect x="30" y="44" width="280" height="76" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="170" y="66" text-anchor="middle" fill="var(--muted)">download server</text>
  <text x="170" y="88" text-anchor="middle">lib.tar.gz</text>
  <text x="170" y="108" text-anchor="middle">lib.tar.gz.sha256</text>
  <line x1="120" y1="120" x2="140" y2="168" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l1-arrow)"/>
  <line x1="220" y1="120" x2="200" y2="168" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l1-arrow)"/>
  <rect x="90" y="170" width="160" height="40" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="170" y="195" text-anchor="middle">compare</text>
  <line x1="170" y1="210" x2="170" y2="232" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l1-arrow)"/>
  <rect x="30" y="234" width="280" height="56" rx="6" fill="var(--bad-soft)" stroke="var(--bad)"/>
  <text x="170" y="257" text-anchor="middle">server swaps both files:</text>
  <text x="170" y="279" text-anchor="middle">the check still passes</text>
  <line x1="340" y1="20" x2="340" y2="290" stroke="var(--line)" stroke-width="1"/>
  <text x="512" y="26" text-anchor="middle" font-weight="600">Reference from your repository</text>
  <rect x="356" y="44" width="150" height="76" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="431" y="66" text-anchor="middle" fill="var(--muted)">download server</text>
  <text x="431" y="88" text-anchor="middle">lib.tar.gz</text>
  <rect x="518" y="44" width="152" height="76" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="594" y="66" text-anchor="middle" fill="var(--muted)">your repository</text>
  <text x="594" y="88" text-anchor="middle">deps.lock</text>
  <text x="594" y="108" text-anchor="middle">(reviewed)</text>
  <line x1="431" y1="120" x2="482" y2="168" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l1-arrow)"/>
  <line x1="594" y1="120" x2="542" y2="168" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l1-arrow)"/>
  <rect x="432" y="170" width="160" height="40" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="512" y="195" text-anchor="middle">compare</text>
  <line x1="512" y1="210" x2="512" y2="232" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l1-arrow)"/>
  <rect x="372" y="234" width="280" height="56" rx="6" fill="var(--ok-soft)" stroke="var(--ok)"/>
  <text x="512" y="257" text-anchor="middle">server swaps the archive:</text>
  <text x="512" y="279" text-anchor="middle">mismatch, the build stops</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Your `deps.lock` holds the SHA-256 of `examplertos-kernel-10.4.2.tar.gz`. The project quietly re-publishes that archive under the same name with one file changed. What does the fetch step shown above do on the next build?',
          kind: 'code',
          choices: [
            {
              t: 'Builds with the new archive, because the file name and the version in it have not changed',
              why: 'The check compares content, and names play no part in it. A file with the same name and different bytes has a different digest.',
            },
            {
              t: 'Stops at the digest check until someone reviews the new archive and changes `deps.lock`',
              ok: true,
              why: 'The recomputed digest no longer equals the committed one, so `sha256sum --check` exits non-zero and `set -e` ends the build. Accepting the new bytes takes a reviewed change to the lock file.',
            },
            {
              t: 'Builds with the old archive, because `curl` keeps the earlier copy when a file is re-published',
              why: '`curl` writes whatever the server sends now. Nothing in the script keeps or prefers an earlier download.',
            },
            {
              t: 'Fails at the download, because HTTPS refuses a file that changed after the certificate was issued',
              why: 'A certificate identifies the server and says nothing about the files it serves. The transfer succeeds, and only a content check can notice the change.',
            },
          ],
        },
      ],
    },
    `### Hash or signature?

You've now seen two kinds of reference value, a recorded hash and a signature. They answer different questions.

A recorded hash says "these are the same bytes I accepted before". It's simple, and it's the right tool for an input you've already chosen.

A signature says "the holder of this key published these bytes". That lets you accept a *new* release you haven't seen before, provided you trust the key and obtained it properly.

Signatures don't help against the compromised-maintainer case, because the hostile release is correctly signed. You handle that case in other ways: don't update automatically, read the changes when you move a pin, and wait before adopting brand-new releases unless they fix something you need.

### Updating a pin is a deliberate act

Pinning is sometimes blamed for failure 1 (the stale vulnerable version). The cause there is the missing owner, and the pin isn't at fault.

Each component needs a named owner who watches its advisories and proposes pin changes. What the pin does is make each change a reviewed event, where otherwise it would happen silently on an arbitrary build.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Vendoring or fetching at build time?',
      md: `Where should the third-party source live? [[Vendoring]] means committing a copy of it into your own repository (or a mirror you control). The alternative is to fetch it from upstream during each build.

**Vendoring** gives you builds that work offline, and that still work in ten years, when the upstream server may no longer exist. That matters for products supported for a decade or more. The exact source is also in your history and in your review tooling. It has costs: the repository grows, you'll be tempted to edit the copy in place (after which it's a private fork that no advisory describes accurately), and you can lose track of which upstream version the copy is.

**Fetching** keeps the repository small and makes the upstream version explicit in the lock data. Its costs are that every build depends on external servers being up, unchanged and honest, and that a release branch may become unbuildable when a server disappears.

**A common choice for long-lived firmware** is this: vendor or mirror everything needed to build a release, record the upstream version and digest beside each copy, keep local changes as separate patch files, and forbid unreviewed edits inside vendored directories. Git submodules pinned to commit hashes on a mirror you control are a workable middle path.

The one option to rule out is fetching unpinned inputs from the internet inside a release build.`,
    },
    {
      t: 'worked',
      title: 'Moving a pin to a fixed release without breaking the fleet',
      problem: `The fictional flight controller pins its RTOS kernel at 10.4.2. The kernel's owner sees an advisory that is fixed in 10.4.3. The current image is 310 KB and the application slot holds 384 KB. The upstream release notes say 10.4.3 changes four files, and a test build with it comes out 1.5 KB larger. Plan the pin change so that a mistake can't leave fielded units unable to boot.`,
      steps: [
        {
          ask: 'What do you review before the lock data changes?',
          md: `Read the upstream changes between the two pins: the diff between the old and new commits, and not only the release notes. You're checking that the fix is what the advisory describes and that nothing unexpected came with it. Then make the change as one reviewed commit that moves the pin (the new commit hash or archive digest) and does nothing else, so it can be reverted on its own.`,
        },
        {
          ask: 'Does the new image still fit, with room to spare?',
          md: `New size: 310 + 1.5 = **311.5 KB**. Headroom: 384 − 311.5 = **72.5 KB**, about **18.9 %** of the slot. It fits. Take the size from the linker map file of the real build, and record it with the release.`,
        },
        {
          ask: "Which of this lesson's checks show that the build used what you pinned?",
          md: `The offline rebuild succeeds with the new pin, so nothing was fetched outside the lock data. The SBOM, regenerated by the build, now lists the kernel at 10.4.3 with the new digest. Compared with the map file, every kernel object that was linked belongs to that entry.`,
        },
        {
          ask: 'How does the release reach devices so that a bad image can be undone?',
          md: `Run the release tests on bench units first. Then release to a small group of fielded units and widen only when they report a confirmed boot (lesson 3 of this part describes the staging). On each device the previous image stays in the other slot until the new one confirms, which is the confirm-or-revert scheme from the **Secure firmware updates** lesson. In the repository, rolling back is a revert of the one commit that moved the pin.`,
        },
      ],
      takeaway: `The fix ships as one reviewed pin change, checked for size, inventory and provenance, and released in stages with the old image still available on the device. A pin change is a firmware change, so it gets the same release discipline as code you wrote yourself.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: updating a dependency',
      md: `A new component version can change timing, memory use or behaviour as well as fixing the flaw, and a unit that fails to boot after an update may need a service visit to recover. Move one pin per release candidate where you can, so that a regression points at one cause. Keep the previous release's lock data and binary archived, so that you can rebuild and reship the known-good image. And don't let a fix skip the release tests because it is "only a library update".`,
    },
    `## Hardware provenance

So far we've dealt with software. The parts on the board raise the same three questions: what is it, where did it come from, and is what arrived what was ordered? Five controls answer them.

### Authorised distribution

Component manufacturers publish lists of authorised distributors. Parts bought through that channel come with traceability to the manufacturer. Parts bought from independent brokers don't, however good the price.

Put the sourcing rule in the purchasing procedure and in the contract with any contract manufacturer. The reason is that the substitution usually happens there, under schedule pressure, without the design team knowing.

### Lot traceability

Record the manufacturer's lot and date codes for security-relevant parts (MCU, secure element, flash, radio module) against the serial numbers of the boards they went into. Then, when a bad lot is identified, you can name the affected units and avoid recalling everything.

### Certificate of conformance

This is a supplier's signed statement that the delivered lot is what was ordered, with the lot identifiers on it. It's a paper control: worth having, and only as strong as the chain behind it.

### Incoming inspection

These are checks on received parts, in proportion to the risk: packaging and label consistency, marking quality, and a sample compared with a known-good reference. For high-risk purchases, specialised test laboratories offer X-ray, decapsulation and electrical testing. Industry standards for counterfeit avoidance and detection are listed in the references.

There's also a check your own production test can do on every unit. Read the device identification that the chip reports, and compare it with what the bill of materials says. Many MCUs expose a device and revision identifier, and a secure element can prove knowledge of a manufacturer-installed key through its attestation or certificate mechanism. See the part's documentation for what is available.

### Provisioning in a controlled place

The moment a device receives its keys is the moment the supply chain can clone or over-produce it. The **Key management** lesson in Embedded Security covered provisioning mechanics. Looking at it from the supply-chain side adds four things to do:

- Decide *where* that step happens: your own facility, a secured station at the manufacturer, or pre-provisioned by the chip vendor.
- Count units in and out, so that the number of provisioned devices equals the number ordered.
- Keep signing and master keys out of the factory, in an [[HSM]] that releases only per-device material.
- Make test firmware unable to run on provisioned units.

One caution covers all five controls. No inspection proves a part genuine. Sourcing from the authorised channel is the main control, and inspection is the detective control behind it.

## Worked example: fixing one row

Let's go back to the advisory from the start of the lesson and repair the inventory so the team can answer it. The fictional flight controller lists its TCP/IP stack like this:

| Component | Source | Version | Verification | Owner |
|---|---|---|---|---|
| TCP/IP stack | inside \`vendor_sdk/\`, unpacked from a zip | unknown | none | none |

Every column that matters is empty. We'll fill them in five steps, which follow the order of the three questions at the start of this lesson.

1. **Identify.** Look for version macros or a changelog inside the directory. If nothing there identifies it, download candidate upstream releases, hash their files and compare them with the files in your tree until one matches. Any file that matches no release has been modified locally, so capture those differences as a patch.
2. **Record.** Add the row: upstream name, exact version, source URL, digest of the upstream archive, and the list of local patches.
3. **Pin and verify.** Replace the anonymous directory with the upstream archive at that version plus the patch files, and put the digest in the lock data.
4. **Assign.** Name an owner, and subscribe that person to the supplier's security advisories.
5. **Generate.** Have the build emit the SBOM entry from this data, so the inventory can't drift from what is built.

With the row complete, the team can read the advisory, see that their version is in the affected range, and start the triage that lesson 3 describes.`,
    {
      t: 'worked',
      title: 'Reconciling provisioned units against the order',
      problem: `A contract manufacturer builds 5,000 units of the fictional flight controller. Each unit receives its per-device credential from a key service you run outside the factory. The key service log shows **5,040** credentials issued. The manufacturer's records show 5,000 units shipped, 25 units that were provisioned and then scrapped after failing final test (serial numbers listed), and 10 units that were reworked and provisioned a second time (both credentials listed against the same serial number).`,
      steps: [
        {
          ask: "How many credentials do the manufacturer's records account for?",
          md: `Shipped units hold one each: 5,000. Scrapped units used one each: 25. Reworked units used one extra each: 10. Total: 5,000 + 25 + 10 = **5,035**.`,
        },
        {
          ask: 'How many are unexplained?',
          md: `5,040 − 5,035 = **5** credentials were issued with no unit behind them in the records. Until they are explained, assume five units exist that you didn't order.`,
        },
        {
          ask: 'What do you ask for, and what should you not do yet?',
          md: `Ask for the serial number and test log behind each of the five, and for evidence that the 25 scrapped units were destroyed. Don't revoke a batch of credentials "to be safe": a credential matched to the wrong serial may belong to a shipped unit, and revoking it can take a customer's working device offline. Match each credential to a serial number first, then act on the ones that stay unexplained.`,
        },
        {
          ask: 'What changes for the next batch?',
          md: `The key service refuses to issue more credentials than the order plus an agreed rework allowance, and you reconcile after every batch instead of once a year.`,
        },
      ],
      takeaway: `The count works only because the credential comes from a system you control. Reconcile per batch, explain each difference by serial number, and act on specific units, never on a guess.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: "A supplier tells you that one lot of secure elements is defective. You recorded lot and date codes for security-relevant parts against board serial numbers. What can you now do that you otherwise couldn't?",
          kind: 'arch',
          choices: [
            {
              t: 'Name the affected boards and recall only those',
              ok: true,
              why: 'The lot code leads straight to the serial numbers of the boards that contain parts from that lot, so the recall can be limited to them.',
            },
            {
              t: 'Prove that the parts in every other lot are genuine',
              why: 'Traceability records where parts went. It proves nothing about whether a lot is genuine, and no inspection proves that either.',
            },
            {
              t: 'Repair the defective parts with a firmware update',
              why: 'The record tells you which boards are affected. Whether software can work around the defect depends on the defect, and the record has no bearing on it.',
            },
            {
              t: 'Skip incoming inspection for that supplier from now',
              why: 'A defective lot is a reason to look harder at a supplier, not less. Traceability and inspection do different jobs.',
            },
          ],
        },
      ],
    },
    { t: 'callout', kind: 'note', md: PAPER },
    {
      t: 'exercise',
      prompt: `The component list below is everything the team behind a fictional telemetry node could reconstruct for last year's release.

| # | Component | How it enters the build | Version on record | Verification | Owner |
|---|---|---|---|---|---|
| 1 | RTOS kernel | git submodule | full commit hash | git object hash | firmware team |
| 2 | Vendor HAL | zip unpacked into the tree in 2022 | "latest at the time" | none | nobody |
| 3 | Crypto library | build script clones the \`main\` branch | branch name | HTTPS only | security lead |
| 4 | Bootloader | build script clones the \`release/1.x\` branch | branch name | HTTPS only | firmware team |
| 5 | Radio blob | file from the vendor portal, committed | vendor version 2.4.1 | SHA-256 in repo, checked by the build | RF contractor (contract ended) |
| 6 | C library and compiler runtime | whatever toolchain is installed on the build PC | not recorded | none | nobody |
| 7 | JSON parser | one \`.c\` file copied from a forum post | unknown | none | nobody |
| 8 | Image-packing script's Python packages | \`pip install\` with no versions given | none | none | CI maintainer |

**First, a number:** for how many of the eight entries do the records let you name the exact upstream version that went into last year's release?

**Then, on paper:** label each entry *unpinned*, *unverifiable*, *unowned* (more than one label may apply) and write one action for each problem.`,
      hints: [
        "A branch name tells you where the build looked. It doesn't tell you what the build found there on the day of the release.",
        'Entries 2 and 7 are frozen in the repository, so you know the *bytes*. Do you know the upstream *version*? Could you match an advisory that says "versions before 4.2 are affected"?',
        'An entry can be pinned and verified and still not be healthy. Look at the owner column of entry 5, then count the entries where the records name an exact upstream version.',
      ],
      answer: { type: 'number', value: 2, tol: 0 },
      solution: `**Two entries: 1 and 5.** Entry 1 is pinned by commit hash, which names exact content. Entry 5 has a vendor version and a digest that the build checks. For the other six, the records can't tell you which upstream version shipped.

Here are the labels and one action for each problem:

| # | Labels | Action |
|---|---|---|
| 1 | none | Keep it. Confirm that the submodule URL is a mirror you control, or that the hash is checked on every build (git does this). |
| 2 | unpinned (version unknown), unverifiable, unowned | Identify the upstream release by comparing file hashes with candidate versions. Record the version and digest, extract local changes as patches, and assign an owner. |
| 3 | unpinned, unverifiable | Pin to a full commit hash of a *released* version, and have the owner review the changes each time the pin moves. A security library built from an unreleased development branch is a finding in itself. |
| 4 | unpinned, unverifiable | Pin to a commit hash. The bootloader is the root of the update path, so last year's release can't currently be rebuilt or audited. Establish which commit shipped by comparing a rebuilt bootloader with the binary read from a retained unit you own. |
| 5 | unowned | The blob is identified and verified, but nobody watches the vendor's advisories. Assign an internal owner and subscribe them. Ask the vendor for an SBOM and a support statement. |
| 6 | unpinned, unverifiable, unowned, and missing from most inventories | Pin the toolchain (a container image or archive referenced by digest), record the compiler and C library versions in the SBOM, and assign an owner. |
| 7 | unverifiable, unowned, origin unknown | Find the real upstream project and adopt a released version of it, or replace it with a maintained parser. Until then, treat it as your own code: review it and fuzz it on the host. Check its licence too. |
| 8 | unpinned, unverifiable | Generate a lockfile with exact versions and digests, install only from it, and make the CI maintainer the owner of its updates. This tool builds and signs the image, so it deserves the same care as the firmware. |

The count of two hides some things. Entries 2 and 7 never change between builds, which feels safe, but you can't match an advisory against "unknown". And entry 5 passes every technical check while nobody is responsible for it.`,
    },
    `## Verifying the defence

A control that's only written down protects nothing. How do you know the controls in this lesson are working? Each one has a test you can run:

- **Offline rebuild.** Check out a release tag on a machine with no network access (or with the network blocked for the build user) and build. If it succeeds, every input was vendored or cached with a digest. If it fails, the failure names an input that was fetched at build time.
- **Tamper test.** Flip one byte in a fetched archive in the cache. The build must stop with a digest mismatch. Then change a branch upstream (on a test mirror). The build output must not change.
- **Inventory against the binary.** Compare the SBOM with the linker map file. Every object file and library that the map shows being linked should belong to a listed component. Anything you can't attribute is a gap in the inventory.
- **Ownership audit.** For each SBOM entry there should be a name. For each name there should be evidence of the last advisory check.
- **Hardware.** Production test records should show the device identifier read from each unit, and the count of provisioned units should match the order.

## Harder application: a substitute flash chip from a broker

Here's a situation to work through on paper. The specified SPI flash chip is unavailable for six months, and the contract manufacturer proposes an "equivalent" part from a broker, with the same footprint and command set. The schedule is tight, and firmware tests pass on five sample boards.

Write the questions you'd need answered before agreeing. Cover at least these:

- the traceability of the proposed parts;
- what a passing functional test on five samples does and doesn't show;
- which security properties of your design depend on the flash chip (think about write-protection features, any one-time-programmable area, and what the **Flash encryption** lesson in Embedded Security assumed about external flash);
- what incoming inspection would be proportionate;
- how the substitution should be recorded so that affected serial numbers can be found later.

Then state what you'd propose instead if the answers aren't available.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: testing the supply-chain controls',
      md: `Run the tamper test on a copy. Corrupt a byte in a scratch copy of the cache or on a test mirror, never in the shared cache that other release builds read, and delete the copy afterwards so the corrupted file can't be picked up later. For hardware, destructive tests such as decapsulation consume the part: test samples taken from the lot, not boards meant for customers, and keep each sample's lot code with its result.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'NTIA: Software Bill of Materials',
          url: 'https://www.ntia.gov/sbom',
          note: 'includes "The Minimum Elements For a Software Bill of Materials"',
        },
        { title: 'CISA: Software Bill of Materials (SBOM)', url: 'https://www.cisa.gov/sbom' },
        { title: 'SPDX specification', url: 'https://spdx.dev/' },
        { title: 'OWASP CycloneDX', url: 'https://cyclonedx.org/' },
        {
          title: 'SLSA: Supply-chain Levels for Software Artifacts',
          url: 'https://slsa.dev/',
          note: 'build provenance and its assurance levels',
        },
        {
          title: 'NIST: Cybersecurity Supply Chain Risk Management (SP 800-161)',
          url: 'https://csrc.nist.gov/projects/cyber-supply-chain-risk-management',
        },
        {
          title: 'OWASP Software Component Verification Standard',
          url: 'https://owasp.org/www-project-software-component-verification-standard/',
        },
        {
          title:
            'SAE AS5553 (counterfeit electrical, electronic and electromechanical parts: avoidance, detection, mitigation and disposition) and SAE AS6171 (test methods for suspect/counterfeit parts)',
          url: 'https://www.sae.org/',
          note: 'standards by title; search the SAE catalogue',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A firmware repository contains a directory `third_party/tcpip/` that has not changed in four years and has no version file. An advisory says "versions before 4.2 are affected". What is the first thing the team must do?',
      kind: 'concept',
      choices: [
        {
          t: 'Identify which upstream release the directory holds, as advisories use upstream versions',
          ok: true,
          why: "Until you've identified the copy, you can't match the advisory to the product at all. The usual method is to compare file hashes with candidate upstream releases.",
        },
        {
          t: 'Nothing, because code that has not changed in four years is stable and therefore unaffected',
          why: "If the local files haven't changed, no fixes were taken either. How old the local copy is tells you nothing about whether it falls in the affected range.",
        },
        {
          t: 'Replace the directory with the newest upstream release today, because newest is always safest',
          why: "Jumping blind across years of releases changes behaviour in ways nobody has tested. And the team still wouldn't know whether the units already shipped are affected.",
        },
        {
          t: 'Scan the directory with a manifest-based SBOM tool, because the tool will report the version',
          why: 'Tools of that kind read package metadata. A bare directory of C files with no manifest gives them nothing to read.',
        },
      ],
    },
    {
      q: 'Which reference does a build pin to if it must get identical source next year, even if the upstream maintainers reorganise their repository?',
      kind: 'concept',
      choices: [
        {
          t: 'A full commit hash, because it is derived from the content it names',
          ok: true,
          why: 'The hash is derived from the content and history, so nobody can re-point it at different files the way they can with a name.',
        },
        {
          t: 'A release tag such as `v2.1.0`, because tags are permanent by design in git',
          why: 'A tag is a named pointer. The convention is that you leave it where it is, but whoever controls the repository can delete it and recreate it somewhere else.',
        },
        {
          t: 'The `stable` branch, because that branch only receives tested commits',
          why: 'Any branch is a moving pointer. What it contains next year is whatever was pushed to it in the meantime.',
        },
        {
          t: 'The repository URL over HTTPS, because the certificate fixes the content',
          why: "The URL and the certificate identify a server. They don't identify a revision of the code stored on it.",
        },
      ],
    },
    {
      q: 'A script downloads `sdk.zip` and `sdk.zip.sha256` from the same vendor server, checks that they match, and proceeds. What does this check establish?',
      kind: 'security',
      choices: [
        {
          t: 'That the archive was not corrupted in transfer, and nothing about who published the file',
          ok: true,
          why: 'Anyone who can replace the archive on that server can also replace the digest beside it. So the check is worth nothing against deliberate tampering.',
        },
        {
          t: 'That the archive is the one the vendor intended to publish, because SHA-256 cannot be forged',
          why: "The strength of the hash function isn't in question here. The problem is where the reference value comes from: the same place as the file.",
        },
        {
          t: 'That the archive contains no known vulnerabilities, because the vendor hashed a clean build',
          why: 'A digest identifies bytes. It tells you nothing about the quality or safety of what those bytes do.',
        },
        {
          t: 'That the vendor signed the archive, because a hash file is a form of digital signature',
          why: 'Making a signature takes a private key, and anyone can check it with the public one. A bare digest is something anybody can compute for any file.',
        },
      ],
    },
    {
      q: 'An SBOM for release 3.2.0 lists a TLS library at a version with a published flaw in its certificate-revocation code. What can you conclude from the SBOM alone?',
      kind: 'security',
      choices: [
        {
          t: 'The component is in the build; whether the flaw matters here still needs a separate triage',
          ok: true,
          why: 'The inventory shows that the component is present. Whether the function is compiled in, reachable and exploitable in this configuration is a separate analysis.',
        },
        {
          t: 'The product is exploitable, because the SBOM proves the vulnerable function is linked',
          why: "An SBOM lists components. It doesn't record which of their functions survived configuration and linker garbage collection.",
        },
        {
          t: 'The product is safe, because an SBOM is only produced for builds that passed a scan',
          why: "Generating an inventory doesn't depend on any scan result. The document describes what the build contains and says nothing about its health.",
        },
        {
          t: 'Nothing, because SBOM version fields are free text and cannot be matched to advisories',
          why: 'Identifiers such as package URLs exist for exactly this purpose: so that feeds can be matched against entries automatically.',
        },
      ],
    },
    {
      q: 'A team vendors a crypto library and, over two years, fixes three small bugs directly in the vendored files. What is the main supply-chain consequence?',
      kind: 'arch',
      choices: [
        {
          t: 'The copy no longer equals any upstream version, so advisories cannot be matched to it',
          ok: true,
          why: "Advisories and fixes are written against upstream releases. A copy that was modified silently can't be matched reliably or updated cleanly. Keeping your changes as separate patches avoids this.",
        },
        {
          t: 'None, because vendored code is frozen and cannot be affected by upstream problems',
          why: 'Any flaw that was in the copied version stays in the copy. Freezing stops new upstream bugs from arriving, and it stops fixes from arriving in the same way.',
        },
        {
          t: 'The library is now more secure than upstream, because three bugs were removed from it',
          why: "Three local fixes don't make up for every upstream fix made in two years. Local edits to cryptographic code are also a risk of their own.",
        },
        {
          t: 'The build becomes non-reproducible, because edited files hash differently on each machine',
          why: "Committed files have the same content on every machine, so reproducibility isn't affected. What suffers is your ability to identify the component.",
        },
      ],
    },
    {
      q: 'Firmware tests pass on five boards built with flash chips bought from a broker during a shortage. What does that result show about the parts?',
      kind: 'circuit',
      choices: [
        {
          t: 'Only that those five samples performed the tested functions at room conditions on that day',
          ok: true,
          why: "A remarked or recycled part can pass a functional test and still fail over temperature, endurance or retention. It can also lack a feature the test didn't exercise.",
        },
        {
          t: 'The lot is genuine, because a counterfeit could not implement the SPI command set correctly',
          why: 'Clones, and remarked lower-grade parts of the same family, implement the common command set well enough to pass basic tests.',
        },
        {
          t: 'The lot is traceable, because working parts must have come from the original manufacturer',
          why: 'Traceability is a documented chain of custody. No electrical result can create that paper trail after the fact, however well the parts work.',
        },
        {
          t: 'Nothing whatsoever, because functional testing can never detect counterfeit parts',
          why: "Functional and parametric tests do catch some counterfeits. They're a useful detective control, with limited coverage.",
        },
      ],
    },
    {
      q: 'Where is the most appropriate place to detect that a contract manufacturer provisioned 200 more devices than were ordered?',
      kind: 'arch',
      choices: [
        {
          t: 'A count of per-device credentials issued by a key service that you control outside the factory',
          ok: true,
          why: 'If each device needs material that only a system outside the factory can release, that system sees every provisioning event. You can then reconcile its count against the order.',
        },
        {
          t: 'The firmware, which can count how many sibling devices exist and refuse to boot above a limit',
          why: 'A device has no reliable way to see how many other units were made. And anything it stores can be reproduced on the extra units.',
        },
        {
          t: 'The SBOM, because it lists every unit that was built from a given firmware release',
          why: 'An SBOM describes the software contents of a build. It keeps no records about individual units.',
        },
        {
          t: 'Incoming inspection of the chips, because over-production shows up as remarked parts',
          why: 'Extra units can be built from entirely genuine parts. Inspecting components deals with a different problem.',
        },
      ],
    },
  ],
} satisfies Lesson;
