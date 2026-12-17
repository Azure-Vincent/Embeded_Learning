import { code, widget, SCOPE } from './util.ts';
import { TOKEN_BUCKET } from './code.ts';
import type { Lesson } from '../../../core/types.ts';

const INVENTORY = String.raw`# 1. On the device itself (embedded Linux): every listening TCP and UDP socket,
#    the address it is bound to, and the process that owns it.
ss -tulpn

# 2. From another machine on your own test network: what is actually reachable.
#    192.0.2.10 stands for your device's address.
nmap -sT -p- 192.0.2.10               # every TCP port
nmap -sU --top-ports 100 192.0.2.10   # the most common UDP ports
nmap -6 -sT -p- 2001:db8::10          # repeat over IPv6 if the device has an address`;

const SS_OUTPUT = String.raw`Netid  State   Local Address:Port   Process
tcp    LISTEN  0.0.0.0:22           sshd
tcp    LISTEN  0.0.0.0:80           httpd
tcp    LISTEN  127.0.0.1:1883       mosquitto
tcp    LISTEN  0.0.0.0:4444         dbgshell
tcp    LISTEN  [::]:23              telnetd
udp    UNCONN  0.0.0.0:5353         mdnsd
udp    UNCONN  0.0.0.0:1900         upnpd`;

const NFT = String.raw`table inet filter {
    chain input {
        type filter hook input priority 0; policy drop;

        iif "lo" accept
        ct state established,related accept

        # Management web UI: wired interface only, from the management subnet only
        iifname "eth0" ip saddr 10.20.0.0/24 tcp dport 443 accept

        # Count what is refused, so that probing shows up in the logs
        counter drop
    }
}`;

export default {
  id: 'def-c-exposure-segmentation',
  title: 'Exposed services, segmentation and device isolation',
  minutes: 66,
  summary:
    "Every listening service and enabled interface is attack surface. You'll learn how to inventory what your device exposes, cut it down, and place the device in a network that limits what a compromise can reach.",
  skills: ['def-c-exposure-inventory', 'def-c-surface-reduction', 'def-c-segmentation'],
  blocks: [
    `## What network exposure is and why it is reduced

How can someone reach a networked device? Through every port it listens on, every radio it has powered and every service it announces. Reducing exposure means listing those items, removing the ones the product doesn't need, and limiting who can reach the rest.

This applies to any product with Ethernet, Wi-Fi, BLE or a cellular modem. It matters most for devices that stay on a customer's network for years. Without this work, a product ships services that nobody chose to ship, and each of them can hold a vulnerability or a default password.

Here's an example of how that looks. A building-automation gateway is an embedded Linux module with Ethernet and Wi-Fi, connected to a fieldbus of valve and fan controllers. Before a customer allows it on their network, they scan it.

The scan finds nine open ports. Among them are a Telnet server, a web interface that accepts \`admin\` / \`admin\`, a service on port 4444 that gives a shell without asking for anything, and a discovery service announcing the model and firmware version to the whole network. The device has also asked the customer's router to forward a port to it from the internet.

None of these appear in the product requirements. Each one got into the image without a decision being made. The next section lists the ways that happens.`,
    {
      t: 'callout',
      kind: 'sim',
      md: SCOPE + ` Scanning in particular is something you do to your own device on your own test network.`,
    },
    `## Where exposure comes from

The previous three lessons hardened the links the product *needs*. This lesson is about everything else that is reachable.

Start with why it's worth doing. A service you don't run can't have a vulnerability, can't have a default password and doesn't need patching. So removing exposure is the cheapest security work available.

It's also work that nobody is assigned. To see why, look at where the exposure comes from:

- **Defaults.** A vendor's reference image or SDK example enables a Telnet or SSH server, a web server, a discovery responder. The product inherits them.
- **Development conveniences.** A debug shell, a test endpoint, a provisioning access point that stays up "for now".
- **Listening on every interface.** Most server code binds to the wildcard address unless told otherwise, so a service meant for a local process is reachable from the network.
- **Helpful protocols.** Discovery and automatic port forwarding exist to make devices easy to find and reach. They have the same effect for an adversary.
- **Credentials that were never changed,** because the same image goes into every unit.

We need a name for the complete set of reachable services and enabled interfaces. Call it the device's **network exposure**. It's the network-facing part of the [[Attack surface]] you mapped in the threat modelling lesson, and the reasoning is the same. For each item, ask who can reach it, whether it authenticates them, how complex the input it parses is, and what privilege the code that parses it has.

## Taking an inventory of your own device

You can't reduce what you haven't listed, so the first job is an inventory. Look from two directions and compare.

From **inside**, the device tells you what is configured to listen. From **outside**, a scan tells you what is reachable.

The differences between the two views tell you something. A port that's open inside but not outside is filtered or bound locally. A port that's open outside and that you can't explain inside means you don't yet understand your own image.

The table lists what to look for and how to find each item.

| What to list | How to find it on your own device |
|---|---|
| Listening TCP and UDP ports | Embedded Linux: the socket list (below). Microcontroller: the build configuration and source, since there is no shell to ask. Search for server components (HTTP server, mDNS, a network console, an update server) and for calls that bind and listen |
| Radios | Which are powered and in what mode: Wi-Fi station only, or also an access point? BLE advertising? Another radio on the module that the product does not use? |
| Discovery and auto-configuration | mDNS and DNS-SD announcements, SSDP/UPnP, any vendor "find my device" broadcast. Capture the device's traffic at boot on your test network and read what it says about itself |
| Debug and service access | UART console, debug shell over the network, JTAG/SWD state, USB interfaces (the wired-bus lesson and the debug-interface lesson in Embedded Security) |
| Web and API interfaces | Every URL and method, including ones the UI does not link to |
| Credentials | Any account, password, PIN or key that is identical on two units or documented in a manual |
| Outbound connections | Every host the device contacts, on which port, and whether it verifies the peer (the secure-channels lesson) |`,
    {
      t: 'code',
      lang: 'sh',
      code: INVENTORY,
      status: 'reviewed',
      caption:
        'Inventory commands for an embedded Linux device you own, written against the iproute2 and Nmap documentation. They were not run here. The addresses are documentation examples. A full UDP scan is slow, which is why UDP services are easier to find from the inside.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Scan gently, and only your own device',
      md: `A small network stack may not cope well with a full scan: the device can drop connections, reset, or stop answering until it is power-cycled. On a device that drives something physical, that is an outage.

Scan a development unit on an isolated test network, not a unit in service. Start with the ports you expect, then widen. Treat a hang or reset during a scan as a defect to fix, since anyone on the network can send the same packets.`,
    },
    `### Reading the result

Let's practise reading the inside view. The listing below shows what the first command could print on the example gateway. It's an illustrative listing, not one captured from a device.`,
    {
      t: 'code',
      lang: 'text',
      code: SS_OUTPUT,
      status: 'pseudo',
      caption: 'An illustrative socket listing. Read the "Local Address" column first.',
    },
    {
      t: 'predict',
      q: 'Using only the listing above, which service can **not** be reached from another machine on the network?',
      choices: [
        {
          t: 'The MQTT broker on port 1883',
          ok: true,
          why: "It's bound to 127.0.0.1, the loopback address, so only processes on the device itself can connect to it. Every other line is bound to a wildcard address.",
        },
        {
          t: 'The Telnet server, because it is bound to `[::]` and not to an IPv4 address',
          why: '`[::]` is the IPv6 wildcard. The service is reachable over IPv6, and on many systems that same socket also accepts IPv4 connections.',
        },
        {
          t: 'The mDNS and UPnP services, because their state is UNCONN and not LISTEN',
          why: 'UDP has no listening state, so UNCONN is what a waiting UDP socket looks like. An unconnected UDP socket bound to a port receives datagrams from anyone.',
        },
        {
          t: 'The debug shell on port 4444, because the port is not a well-known one',
          why: 'A port number is only a number. A full scan finds it in seconds, and the wildcard binding makes it reachable.',
        },
      ],
      reveal:
        "The binding address is a per-service control you already have. The broker's author chose loopback, so the broker needs no firewall rule and no network authentication to be safe from the network. The Telnet line shows the opposite habit. It also shows why the inventory has to include IPv6.",
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Filtering IPv4 and forgetting IPv6',
      md: `A device with IPv6 enabled gives itself a link-local address without any configuration, and it may acquire a global one from the network.

Firewall rules written only for IPv4 don't apply to that traffic. So every service bound to a wildcard address is reachable over IPv6 with no filtering at all.

Either disable IPv6 deliberately, or write the rules for both families (the \`inet\` table type in nftables covers both) and scan over both.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'The inside view lists `udp 0.0.0.0:1900 upnpd`. Your outside scan was the full TCP scan from the commands above, and it shows nothing on port 1900. What do you conclude?',
          kind: 'concept',
          choices: [
            {
              t: 'The scan never tested UDP',
              ok: true,
              why: 'A TCP scan sends TCP probes only, so it says nothing about a UDP service. Run the UDP scan, and meanwhile trust the inside view, which shows the service bound to every interface.',
            },
            {
              t: 'A filter blocks port 1900',
              why: 'A filter would explain the gap only if the scan had probed that port over the right protocol. This result carries no information about UDP traffic.',
            },
            {
              t: 'upnpd only answers on loopback',
              why: 'The binding address in the listing is the wildcard 0.0.0.0, so the socket receives datagrams arriving on any interface.',
            },
            {
              t: 'The inside view is out of date',
              why: 'The inside view comes from the device itself and is the more direct of the two. Explain a difference before you distrust either view.',
            },
          ],
        },
      ],
    },
    `## Reducing exposure: remove, restrict, authenticate, keep

Now you have the inventory. For each item in it, choose one of four outcomes. Prefer them in this order.

**1. Remove.** The service isn't in the production image at all: not installed, not compiled in, the radio's driver not built.

This is stronger than "disabled in configuration". A later defect can change configuration, and code that is absent can't be started. Telnet, development shells and unused discovery responders belong here. Make the release build fail if a forbidden component is present, as the Authentication lesson did for factory commands.

**2. Restrict.** The service is needed, but not by everyone, everywhere, all the time. That gives you three ways to narrow it:

- *Bind to the right interface.* A service used only by local processes binds to loopback. A management interface binds to the wired service port, not to the customer-facing network.
- *Filter.* A default-deny packet filter admits only the listed flows.
- *Limit in time.* A provisioning access point or pairing mode opens on a physical action and closes on a timer.

**3. Authenticate.** Whatever remains reachable identifies its caller before doing anything else, with a credential that is unique per device or set by the owner at first use.

A universal default password is a hard-coded credential with a login page in front of it. ETSI EN 303 645 and NIST IR 8259A both put the absence of universal default credentials near the top of their baseline requirements for exactly this reason. Add rate limiting as well, so that guessing is slow and visible.

**4. Keep.** The item is required, exposed as intended, and written down with its justification, so that the next reviewer knows it was a decision.

The "filter" option under Restrict looks like this on an embedded Linux device.`,
    {
      t: 'code',
      lang: 'text',
      code: NFT,
      status: 'reviewed',
      caption:
        'A default-deny input policy in nftables for the gateway, written against the nftables documentation. It was not loaded on a device here. The interface names and subnets are examples.',
      explain: [
        { lines: '1', md: 'The `inet` family makes the table apply to IPv4 and IPv6 together.' },
        {
          lines: '3',
          md: '`policy drop` is the default-deny decision. A packet that matches no rule is discarded.',
        },
        {
          lines: '5-6',
          md: 'Local processes may talk to each other, and replies to connections the device itself opened are allowed in. That second rule is what makes outbound-only designs work.',
        },
        {
          lines: '9',
          md: 'This is the one explicit inbound flow. It says who may connect (source subnet), from where (interface) and to what (port).',
        },
        {
          lines: '12',
          md: 'Everything else is counted before the policy drops it. If that counter rises, something is probing the device.',
        },
      ],
    },
    {
      t: 'check',
      questions: [
        {
          q: 'With this rule set loaded, a laptop at 10.20.0.57 plugged into `eth0` opens an SSH connection to port 22. What happens?',
          kind: 'code',
          choices: [
            {
              t: 'It is counted and dropped',
              ok: true,
              why: 'The only inbound rule names port 443. A new connection to port 22 matches nothing until the last rule, which counts it and drops it.',
            },
            {
              t: 'It is accepted from that subnet',
              why: 'The subnet appears in one rule, and that rule is limited to port 443 on `eth0`. A source address alone admits nothing.',
            },
            {
              t: 'It is accepted as related traffic',
              why: 'Established and related traffic belongs to connections that already exist. A new SSH connection is neither.',
            },
            {
              t: 'It is dropped without a trace',
              why: 'Packets that reach the end of the chain pass through the counter rule first, which is what makes probing visible.',
            },
          ],
        },
        {
          q: "The gateway opens an outbound TLS connection to its broker on port 8883, and the rule set has no rule for 8883. Do the broker's replies get in?",
          kind: 'code',
          choices: [
            {
              t: 'Yes, as established traffic',
              ok: true,
              why: 'The device opened the connection, so the replies belong to an established connection and the second rule accepts them. No inbound rule for 8883 is needed.',
            },
            {
              t: 'No, the policy drops them',
              why: 'The policy applies only to packets that no rule matched. Replies to a connection the device opened are matched earlier in the chain.',
            },
            {
              t: 'Only if they come over eth0',
              why: 'The interface condition belongs to the HTTPS rule. The rule for established traffic has no interface condition.',
            },
            {
              t: 'Only over IPv4, as written',
              why: 'The table is of the `inet` family, so the same rules apply to IPv6.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Load a default-deny policy without locking yourself out',
      md: `This rule set admits only HTTPS from the management subnet. If you are logged in over SSH when you load it, the established rule keeps your current session alive, and your next login is refused.

Work on a bench unit that has a serial console as a second way in. Check the file before loading it (\`nft -c -f\` parses it without applying it). While you test, arrange an automatic way back, such as a timer that restores the previous rule set after a few minutes unless you cancel it. Before shipping, run a firmware update on a unit with the new rules loaded, so you know they don't block the update path.`,
    },
    `What about a microcontroller? There's usually no packet filter to configure there. The equivalents are:

- don't start the server;
- bind its socket to one interface's address where the stack allows it;
- check the peer address in the accept path;
- keep the number of simultaneous connections small, so that the device can't be exhausted.

### Rate limiting a service

The Authentication lesson rate-limited PIN attempts with a persistent counter. A network service needs a second kind of limit, one that protects the *device*: a cap on how many requests per unit time it will do expensive work for, whoever sends them.

The usual tool is a **token bucket**. Picture a bucket that holds a fixed number of tokens and is topped up at a steady rate. Each request spends one token, and a request that finds the bucket empty is refused. The result is that a short burst is allowed, and after it a steady rate.`,
    code(TOKEN_BUCKET, 'host-tested', {
      caption:
        'A token bucket that uses a millisecond tick. It was compiled and run on the host, including across the 32-bit tick wrap.',
      explain: [
        {
          lines: '22',
          md: 'Unsigned subtraction gives the right elapsed time even when the tick counter has wrapped past zero between the two calls.',
        },
        {
          lines: '25-27',
          md: 'If enough time has passed to fill the bucket, set it to capacity. The comparison against the free space comes first, and that means the addition on line 29 can never overflow.',
        },
        {
          lines: '29-30',
          md: "In the other case, credit the whole tokens earned, and advance the reference time by exactly the time they represent. That way a partial interval isn't lost.",
        },
        {
          lines: '32-35',
          md: 'An empty bucket refuses the request before any parsing or cryptography is done for it. That ordering is what protects the CPU.',
        },
      ],
    }),
    {
      t: 'exercise',
      prompt: `A login endpoint uses the bucket above with \`capacity = 5\` and \`refill_ms = 2000\`. The bucket starts full, and someone sends login attempts as fast as the network allows for exactly one hour. **How many attempts are processed?**`,
      hints: [
        'Think about the start: the bucket is full, so the burst allowance is spent in the first moments.',
        'After the burst, one attempt is earned every 2 seconds. One hour is 3600 seconds, so work out how many are earned and add the burst.',
      ],
      answer: { type: 'number', value: 1805, tol: 1 },
      solution: `There are two parts to add. The initial burst gives 5. During the hour the bucket earns 3600 ÷ 2 = 1800 more. Together that's **1805**.

What does that mean for a six-digit PIN? It's about 0.18 % of the space per hour, and the whole space in roughly 23 days. So a global bucket alone isn't a sufficient defence for a short secret. It bounds load and slows guessing. It must be combined with the persistent lockout from the Authentication lesson or, better, with a secret too large to guess.

Notice the cost too. While someone else is draining the bucket, the legitimate user is refused as well. Per-source buckets reduce that, within the memory you can afford.`,
    },
    {
      t: 'worked',
      title: 'Sizing two buckets for the installer web interface',
      problem: `The gateway's installer web interface loads a page with 12 requests at once, then sees at most one request every 2 seconds while an installer works. Logins go to a separate endpoint. Treat these as figures you measured on your own bench unit with the real interface (they are example numbers here).

Choose \`capacity\` and \`refill_ms\` for a page bucket and a login bucket, and work out what a sender going as fast as possible for one hour gets through each.`,
      steps: [
        {
          ask: 'What capacity does the page bucket need?',
          md: 'At least 12, so that a page load is never refused partway: `capacity = 12`. A smaller value would make the interface fail for the installer, which is the rate limit breaking the product.',
        },
        {
          ask: 'What refill gives normal use some headroom, and what does a flood get through?',
          md: "Normal use needs one request per 2 s, which is `refill_ms = 2000` with no margin. Choose 500 ms, four times the need, so ordinary use never empties the bucket. A flood for one hour gets 12 + 3 600 s ÷ 0.5 s = 12 + 7 200 = 7 212 requests. That bounds the work the device does, which is this bucket's job.",
        },
        {
          ask: 'What does a login bucket with `capacity = 3` and `refill_ms = 10000` allow in an hour?',
          md: '3 + 3 600 ÷ 10 = 3 + 360 = 363 attempts. Against a six-digit PIN (10⁶ values) that is 363 ÷ 10⁶ = 0.0363 % per hour, and the whole space in 10⁶ ÷ 360 ≈ 2 778 hours, about 116 days. Slower than the exercise above, and still not enough alone: keep the persistent lockout or a longer secret.',
        },
        {
          ask: "How do you check that the buckets don't lock out installers?",
          md: 'On your bench unit, run the real interface through a full installation with the buckets in place and count refusals: there should be none. In the field build, log each refusal with the bucket that caused it, so a value that is too tight shows up during installs, and keep `capacity` and `refill_ms` as settings an update can change.',
        },
      ],
      takeaway:
        'Size the burst from the largest legitimate burst, give the refill clear headroom over normal use, and compute what a flood gets: 7 212 page requests and 363 logins per hour here. Then test with the real client before release, so the limit protects the device without refusing its users.',
    },
    `## Network segmentation

So far we've worked on the device itself. A hardened device can still turn out to have a defect. What can an adversary then reach *from* the device, and what could reach the device in the first place? The network it sits in decides both.

On a **flat network**, every host can open a connection to every other host. An office laptop that opens a malicious attachment can connect to every controller in the building, and a compromised camera can connect to the file server.

[[Network segmentation]] divides the network into zones (separate subnets or VLANs) that are joined only through a filtering point. At that point, a default-deny rule set lists the flows allowed between zones.

Embedded devices belong in their own segment, for reasons that follow from what they are:

- they run for many years and are updated rarely, so known defects stay present longer than on a managed computer;
- they cannot run the monitoring and protection software an IT department puts on its computers;
- they need very few flows, which makes a strict rule set practical;
- some of them move physical things, so the consequence of reaching them is not only loss of data.`,
    {
      t: 'ascii',
      text: String.raw`  Flat                                   Segmented

  laptops  cameras  HVAC ctrl  server    office zone        device zone
     |        |         |        |       laptops, server    HVAC controllers
  ---+--------+---------+--------+---        |                    |
        everything reaches everything     ---+----[ filter ]------+---
                                                    |
                                          allowed flows only:
                                          mgmt station -> controller : 443
                                          controller   -> broker     : 8883
                                          everything else: drop, count`,
      caption:
        'The same hosts on a flat network and on a segmented one. The rule set is short because the controllers need so little.',
    },
    `Segmentation works in both directions. It protects the device from the rest of the network, and it protects the rest of the network from the device.

As the device's designer, you usually don't run the customer's network. So what's your part in this? You contribute two things.

First, **make segmentation possible**. The product must work with only its documented flows open, with no dependence on broadcast discovery across subnets or on reaching arbitrary hosts.

Second, **document the flows**: a table of direction, peer, protocol and port, and purpose. A customer can't write a default-deny rule for a device whose vendor can't say what it needs.

For reference, NIST SP 800-82 describes segmentation for operational technology networks, and the IEC 62443 series structures the same idea as zones and conduits.

## Gateways and one-way flows for safety-critical buses

Segmentation also applies inside a single product. The wired-bus lesson introduced a gateway between CAN segments. The same structure applies inside any product that combines a part with a large attack surface and a part that controls something physical.

Give the two parts names. The **information domain** holds connectivity, media, apps, the user interface and the update client. The **control domain** is the bus with the actuators and their controllers.

Now list the flows the product needs between them:

- **Control to information:** status for display and telemetry. Many values, frequently.
- **Information to control:** very little. Perhaps a handful of setpoints, and diagnostic or update sessions under special conditions.

The gateway's rule set follows directly from that list. Status flows outward. Inward, the gateway accepts only the listed messages, checks each value against its permitted range, limits their rate, and makes the dangerous ones conditional on state. For example, it allows a diagnostic session only when the machine is stopped and the request is authenticated. Everything else is dropped and logged.

What if *nothing* needs to flow inward? Then enforce that in hardware. A **one-way flow**, also called a [[Data diode]], is a link that is physically able to carry data in one direction only: a serial link with only the transmit line connected, an opto-isolator, a bus interface with no transmit path wired. Its value is that it holds even if the software on the information side is completely compromised.`,
    {
      t: 'figure',
      caption:
        'The information/control split inside one product: status flows out freely, and only a short, checked list of messages crosses the gateway inwards. Where nothing at all must flow inwards, a one-way link replaces the inward path.',
      svg: `<svg viewBox="0 0 700 276" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Information domain and control domain joined by a gateway; status flows out, a few checked commands flow in">
  <defs>
    <marker id="dl4-dom-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--ok)"/></marker>
    <marker id="dl4-dom-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--warn)"/></marker>
  </defs>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="20" y="20" width="220" height="190" rx="8" fill="var(--surface)"/>
    <rect x="290" y="60" width="130" height="110" rx="6" fill="var(--copper-soft)"/>
    <rect x="470" y="20" width="210" height="190" rx="8" fill="var(--surface)"/>
  </g>
  <g stroke="var(--ok)" stroke-width="3" fill="none">
    <line x1="468" y1="75" x2="428" y2="75" marker-end="url(#dl4-dom-ok)"/>
    <line x1="288" y1="75" x2="248" y2="75" marker-end="url(#dl4-dom-ok)"/>
    <line x1="30" y1="234" x2="80" y2="234"/>
  </g>
  <g stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="5 4" fill="none">
    <line x1="242" y1="155" x2="284" y2="155" marker-end="url(#dl4-dom-warn)"/>
    <line x1="422" y1="155" x2="464" y2="155" marker-end="url(#dl4-dom-warn)"/>
    <line x1="30" y1="258" x2="80" y2="258"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="130" y="46" font-weight="600">Information domain</text>
    <text x="130" y="86">connectivity</text>
    <text x="130" y="112">user interface</text>
    <text x="130" y="138">apps and media</text>
    <text x="130" y="164">update client</text>
    <text x="355" y="92" font-weight="600">Gateway</text>
    <text x="355" y="114">allow-list</text>
    <text x="355" y="136">range and rate</text>
    <text x="355" y="158">state checks</text>
    <text x="575" y="46" font-weight="600">Control domain</text>
    <text x="575" y="86">control bus</text>
    <text x="575" y="112">actuators</text>
    <text x="575" y="138">their controllers</text>
    <text x="92" y="239" text-anchor="start">status and telemetry out: many values, frequently</text>
    <text x="92" y="263" text-anchor="start">inward: a short list, each checked for range, rate and state</text>
  </g>
</svg>`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Filtering gateway or hardware one-way link?',
      md: `A **filtering gateway** is flexible: it can admit a few inward commands, apply range and state checks, and be updated. Its guarantee is only as good as its firmware. That firmware is itself software exposed to both sides, so it must be small, reviewed and protected by secure boot.

A **hardware one-way link** has no rule set to get wrong and nothing to compromise. It also can't carry acknowledgements, so protocols that need a reply have to be redesigned around repetition or sequence numbers. And it rules out inward commands entirely.

Choose hardware enforcement when the requirement really is "telemetry out, nothing in". Choose a gateway when inward flows are needed, keep the list short, and treat the gateway as the most security-critical firmware in the product. A common compromise is to use both: a one-way path for telemetry and a separate, narrow, authenticated path for the few commands.

Be careful with software settings that resemble hardware ones. A CAN controller's listen-only mode stops a node transmitting, but it's a register setting, and firmware that has been taken over can change it. Leaving the transmit line unconnected can't be undone from software.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Telemetry must go from the control side to a display unit, and the telemetry protocol waits for an acknowledgement of each message before sending the next. The team wants a hardware one-way link. What follows?',
          kind: 'arch',
          choices: [
            {
              t: 'The protocol has to change first',
              ok: true,
              why: 'A one-way link has no return path, so an acknowledgement can never arrive. The protocol must be redesigned around repetition or sequence numbers before the link can carry it.',
            },
            {
              t: 'The link carries the acknowledgements',
              why: 'A link that is physically one-way cannot carry anything back, whatever the software on either end expects.',
            },
            {
              t: 'Listen-only mode can stand in for it',
              why: 'Listen-only is a register setting that compromised firmware can change, and it leaves the acknowledgement problem where it was.',
            },
            {
              t: 'Telemetry must then be encrypted',
              why: 'Encryption decides who can read the data. The problem here is the direction in which the acknowledgements need to travel.',
            },
          ],
        },
      ],
    },
    `The default-deny rules from the segmentation section have to be introduced on a network that is already running. Here's how to do that without cutting a device off.`,
    {
      t: 'worked',
      title: 'Moving installed controllers into a filtered segment',
      problem: `A building has 40 HVAC controllers on a flat network. The vendor's flow table lists two flows, as in the diagram earlier: management station → controller on TCP 443, and controller → broker on TCP 8883. The plan is to move the controllers into a device zone behind a filter that allows only those flows.

Before enforcing, the filter runs for 7 days with the same rules but a final rule that counts what *would* be dropped instead of dropping it. The counter shows 40 outbound connections each night, one per controller, to an update server on TCP 443. (All numbers are assumptions for the example.) Plan the change.`,
      steps: [
        {
          ask: 'What would enforcement have done to the nightly connections?',
          md: 'They match neither documented flow, so the filter would drop them. Over 7 days that is 40 × 7 = 280 refused update checks, and no controller would receive another update. Nothing would look broken until the day an update mattered.',
        },
        {
          ask: 'What do you change before enforcing?',
          md: "Add the flow as narrowly as you can name it: controllers → the update server's address, TCP 443, outbound only. Then tell the vendor their flow table is missing it, since the next customer will meet the same gap. Run the counting mode again until the would-drop counter stays at zero for controller traffic.",
        },
        {
          ask: 'How do you enforce in stages?',
          md: 'Enforce for one or two controllers first and exercise every function on them, including a firmware update from the update server and a management session from the station. Then widen to the rest. The segment test from the verification list is exactly this check.',
        },
        {
          ask: 'What is the way back, and what must it not depend on?',
          md: 'Keep the previous rule set saved on the filter, so reverting is one change made at the filter itself. It must not depend on reaching the controllers, because a mistake in the rules is precisely what would stop you reaching them.',
        },
      ],
      takeaway:
        'Run a new rule set in counting mode first, turn every unexplained would-drop into either a documented flow or a finding, enforce on a few devices while testing updates and management, and keep a way back that lives on the filter.',
    },
    `## Outbound-only connectivity

A device that listens for inbound connections must be reachable. And whatever makes it reachable to its owner makes it reachable to others. Is there a way to be controllable without listening? Yes: the device can **initiate every connection itself**. It works like this:

1. The device opens a mutually authenticated TLS connection to its service, as in the secure-channels lesson.
2. It keeps that connection open, or reconnects on a schedule.
3. Commands for the device travel back over the connection the device opened (a publish/subscribe protocol such as MQTT works this way).

Look at what that gives you. The device has no listening ports on its network interface. The filter in front of it can drop all unsolicited inbound traffic. And it works behind address translation without any port forwarding.

In particular, it never needs to ask a router to open a port by UPnP. That's how the example gateway at the start of this lesson became reachable from the internet.

Outbound-only moves the exposure; it doesn't delete it. Three things remain:

- The service the devices connect to is now the control point for the whole fleet, and it has to be defended accordingly.
- Commands arriving over the connection still need authorisation. The most dangerous ones (firmware updates above all) keep their own end-to-end signature, so that a compromised service can't issue them.
- The product needs a defined behaviour when the internet is unavailable, and that sometimes brings a local interface back in. If it does, that interface goes through the four outcomes above like any other.`,
    {
      t: 'exercise',
      prompt: `You are reviewing the **HX-200**, a fictional heat-pump controller (embedded Linux, Ethernet, Wi-Fi and BLE on one module, a fieldbus to the compressor inverter). Its inventory:

| # | Interface or service | Detail |
|---|---|---|
| 1 | TCP 23, Telnet | Root login without password; came with the module vendor's image |
| 2 | TCP 22, SSH | Password login; the root password is the same on every unit |
| 3 | TCP 80, web interface | HTTP; \`admin\` / \`admin\`; used by installers to set heating curves |
| 4 | TCP 502, Modbus/TCP | For integration with a building management system; the protocol has no authentication |
| 5 | UDP 5353, mDNS | Announces a hostname containing model and firmware version |
| 6 | UPnP client | Asks the router to forward internet port 8080 to the web interface |
| 7 | Outbound TCP 8883 | MQTT over TLS to the vendor's service; server certificate verified; one client certificate shared by all units |
| 8 | Wi-Fi access point | Open network for first-time set-up; stays on alongside the home network |
| 9 | BLE advertising | Used only by the factory test fixture |
| 10 | UART header | Root shell at a fixed baud rate |
| 11 | Fieldbus to the inverter | Carries compressor speed commands; inverter obeys any well-formed frame |
| 12 | USB host port | Firmware update from a memory stick; all class drivers enabled |

For **each** item decide **remove**, **restrict**, **authenticate** or **keep**, with one sentence of justification. Several items need more than one verb. Do the whole table before opening the solution.`,
      hints: [
        'For each item, start with one question: "does a production unit in a customer\'s house need this at all?". Four of the twelve don\'t.',
        'For the items that are needed, ask who needs them, from where and when. Installers on site, a building management system on a known subnet, and the vendor service are three different answers.',
        'Item 7 already verifies the server, so that half is fine. Look at the other end of the handshake.',
        "Item 11 can't be authenticated without changing the inverter. So what could limit who is able to reach that bus instead?",
      ],
      solution: `Here's one defensible set of decisions. Compare the verbs with yours first, then the reasons.

| # | Decision | Justification |
|---|---|---|
| 1 | **Remove** | No production use; unauthenticated root. Take the package out of the image and fail the build if it reappears. |
| 2 | **Remove**, or restrict and authenticate | If field service does not need it, remove. If it does: key-based login with a per-device or per-technician key, no password login, bound to the wired service interface, off until enabled by a physical action. A fleet-wide password is a hard-coded credential. |
| 3 | **Restrict and authenticate** | Needed by installers. Serve it over TLS, replace the default with a per-device password from the label or force one to be set at first use, rate-limit logins, and do not expose it beyond the local segment. |
| 4 | **Restrict** | Needed, and the protocol cannot authenticate. Off by default; when enabled, bind to the wired interface and accept only the configured management address; document that it must sit on a dedicated segment. Record the residual risk. |
| 5 | **Restrict** | Discovery may be wanted during set-up. Remove the model and version from the name, and announce only while set-up mode is active. |
| 6 | **Remove** | Exposes item 3 to the internet without the owner deciding to. Remote access goes through item 7. |
| 7 | **Keep**, fix authentication | Outbound-only is the right pattern and the server is verified. The shared client certificate lets one extracted key impersonate every unit: issue per-device keys and certificates. |
| 8 | **Restrict** | Needed once. Start on a button press, time-limit it, authenticate with a proof of possession, and never run it alongside the home network. |
| 9 | **Remove** | Factory-only. Disable the radio in the production configuration, or do not build the BLE stack into the production image. |
| 10 | **Remove**, or authenticate | No shell in production builds; if a service console is required, authenticate it per device. Reduce boot output. |
| 11 | **Keep**, restrict what reaches it | It is the product's function. Only the control process may write to the bus; the network-facing processes run without access to the bus device and pass requests through a small interface that checks ranges and rates. That is the information/control split inside one box. |
| 12 | **Restrict** | Build in only the mass-storage class, verify the image signature and version, and consider enabling the port only from the local user interface. |

Look at what's left after these decisions. The device exposes a TLS web interface and, optionally, Modbus on the wired side. It opens one outbound connection. And it has two interfaces that appear only on a physical action. That list is short enough to write into the installation manual as the device's required flows.`,
    },
    `If you'd like to carry the exercise into a structured form, the worksheet below is the one from the threat modelling lesson. Enter each remaining HX-200 interface as an entry point, and write the threat and mitigation next to it.`,
    widget(
      'threat-model',
      { template: 'blank' },
      'Use the entry-points column for the interfaces you decided to keep, restrict or authenticate. When you have finished, export the result to your notebook.',
    ),
    `## Verifying the result

The decisions above only hold if you test them, and keep testing them. Run these checks on your own device and test network, as release tests that are repeated for every build:

- **Scan from outside**, over IPv4 and IPv6, TCP and common UDP, from each network the device has an interface on. The result must equal the documented list. An unexpected open port fails the build.
- **Compare with the inside view** and explain every difference.
- **Boot capture:** record the first minutes of traffic, and confirm that the device announces only what you intend and contacts only the documented hosts.
- **Default-credential test:** try every credential that appears in any manual or reference image.
- **Segment test:** put the device behind a filter that allows only its documented flows, and confirm that every function still works.
- **Gateway tests:** from the information side, send each disallowed identifier or command, an allowed one with an out-of-range value, and an allowed one above its rate limit. Each must be dropped and counted.

## A harder case: a public charging station

Here's a product to analyse yourself. A public charging station for electric bicycles contains three parts:

- a payment terminal module (certified, supplied by a third party, with its own cellular modem);
- a main controller running embedded Linux, with Ethernet to the site network and a touch display;
- a power controller on a microcontroller that switches the charging outputs and measures current, connected to the main controller by CAN.

The operator wants remote monitoring, remote firmware update of the main controller, and the ability to disable an output remotely for maintenance.

Produce five things:

- (a) The inventory you would *expect* to find, as a table like the one in the exercise, before you have seen the device.
- (b) The domain split, naming which component is the gateway and which flows cross it in each direction.
- (c) A decision, with reasons, on whether "disable an output remotely" may cross into the control domain, and under what checks.
- (d) The flow table you would hand to the site's network administrator.
- (e) Three tests from the verification list, adapted to this product, with their expected results.

Then state one thing you would ask the payment module's supplier, given that you can't inspect the module.`,
    {
      t: 'refs',
      items: [
        {
          title: 'NIST IR 8259A: IoT Device Cybersecurity Capability Core Baseline',
          url: 'https://csrc.nist.gov/pubs/ir/8259/a/final',
          note: 'Logical access to interfaces as a baseline capability.',
        },
        {
          title: 'NIST SP 800-82 Rev. 3: Guide to Operational Technology (OT) Security',
          url: 'https://csrc.nist.gov/pubs/sp/800/82/r3/final',
          note: 'Network segmentation and boundary protection for control systems.',
        },
        {
          title: 'ETSI EN 303 645: Cyber Security for Consumer Internet of Things — Baseline Requirements',
          url: 'https://www.etsi.org/technologies/consumer-iot-security',
          note: 'No universal default passwords; minimise exposed attack surfaces.',
        },
        { title: 'OWASP Internet of Things Project', url: 'https://owasp.org/www-project-internet-of-things/' },
        { title: 'MITRE EMB3D threat model for embedded devices', url: 'https://emb3d.mitre.org/' },
        { title: 'RFC 6762: Multicast DNS', url: 'https://www.rfc-editor.org/rfc/rfc6762' },
        { title: 'nftables wiki (Netfilter project)', url: 'https://wiki.nftables.org/' },
        { title: 'CWE-1392: Use of Default Credentials', url: 'https://cwe.mitre.org/data/definitions/1392.html' },
        { title: 'CWE-1125: Excessive Attack Surface', url: 'https://cwe.mitre.org/data/definitions/1125.html' },
      ],
    },
  ],
  quiz: [
    {
      q: 'A team finds a Telnet server in its production image. Which response is strongest?',
      kind: 'security',
      choices: [
        {
          t: 'Remove the package from the image and fail the build if it returns',
          ok: true,
          why: "Code that is absent can't be started by a configuration error or a later defect. The build check then stops it coming back with an SDK update.",
        },
        {
          t: 'Leave it installed but disabled in the start-up configuration',
          why: 'A disabled service is one configuration change away from running. The binary also stays available to anything that gains a foothold on the device.',
        },
        {
          t: 'Move it to a high, unusual port number so that scans do not find it',
          why: 'A full port scan covers every port in seconds, so the service is exactly as reachable as it was before.',
        },
        {
          t: 'Set a strong root password, identical across the fleet for supportability',
          why: 'A fleet-wide password can be recovered from one unit. On top of that, Telnet sends it across the network in the clear.',
        },
      ],
    },
    {
      q: 'A local message broker is used only by two processes on the same device. Its configuration contains this line. What should change?',
      code: 'listener 1883 0.0.0.0',
      kind: 'code',
      choices: [
        {
          t: 'Bind it to 127.0.0.1 so that only local processes can connect',
          ok: true,
          why: 'The wildcard address accepts connections from every interface. Binding to loopback takes the service off the network without needing any firewall rule.',
        },
        {
          t: 'Change the port to 8883, which is the secure MQTT port',
          why: "A port number doesn't add encryption, and it doesn't restrict who can connect. The binding address is what decides reachability.",
        },
        {
          t: 'Nothing; a broker that only local processes use is not reachable from outside',
          why: 'The socket binding decides reachability. Who is expected to use the service has no effect on it, and this socket accepts remote connections.',
        },
        {
          t: 'Bind it to `[::]` so that only IPv6 hosts, which are rare, can reach it',
          why: "That's the IPv6 wildcard. IPv6 link-local addresses exist on most networks without anyone configuring them.",
        },
      ],
    },
    {
      q: 'Why does a device vendor publish a table of the network flows its product needs?',
      kind: 'concept',
      choices: [
        {
          t: 'So the operator can write default-deny rules that still let it work',
          ok: true,
          why: "A segment filter lists the allowed flows. Without the vendor's list, the operator has to either guess or allow everything.",
        },
        {
          t: 'So that attackers know which ports are protected and do not waste time on them',
          why: 'The published flows are there for the defender. An attacker learns the open ports from a scan whether the table exists or not.',
        },
        {
          t: 'Because listing the ports makes the services on them compliant with security standards',
          why: "Documentation doesn't change what a service does. Each listed service still has to be justified and protected.",
        },
        {
          t: 'So the operator can open the listed ports on the internet router for remote access',
          why: "Exposing a device's services to the internet is the opposite of segmentation. The table is meant for the internal filter.",
        },
      ],
    },
    {
      q: "Telemetry must flow from a control bus to a connected display unit, and nothing may ever flow back. Which implementation holds even if the display unit's software is fully compromised?",
      kind: 'arch',
      choices: [
        {
          t: "A link on which only the control side's transmit line is connected",
          ok: true,
          why: "There's no physical path for data in the other direction. No software state on either side can create one.",
        },
        {
          t: "Setting the display unit's CAN controller to listen-only mode at start-up",
          why: 'Listen-only is a register setting. Software that has taken over the unit can write that register again.',
        },
        {
          t: 'A gateway rule on the display unit that drops all frames towards the control bus',
          why: "The rule runs on the very component we're assuming is compromised, so it is under the adversary's control.",
        },
        {
          t: 'Authenticating every telemetry frame with a MAC and a counter',
          why: 'That lets the display trust what it receives. It does nothing to stop the display unit from transmitting.',
        },
      ],
    },
    {
      q: "A device opens one mutually authenticated TLS connection to its vendor's service and has no listening ports. Which risk remains and needs its own control?",
      kind: 'security',
      choices: [
        {
          t: 'A compromised service could send commands to every device',
          ok: true,
          why: 'The service is now the control point for the fleet. Two things limit what its compromise allows: authorisation of commands, and end-to-end signatures on the dangerous ones such as updates.',
        },
        {
          t: "Hosts on the local network can connect to the device's open ports",
          why: "With no listening sockets, there's nothing for a local host to connect to. That is the benefit of the pattern.",
        },
        {
          t: 'The home router must forward a port to the device for commands to arrive',
          why: 'Commands travel back over the connection the device opened. That connection passes through address translation without any forwarding.',
        },
        {
          t: 'A party on the network path can read the commands, since outbound traffic is unfiltered',
          why: 'The connection is TLS with both ends authenticated, so a party on the path sees only ciphertext.',
        },
      ],
    },
    {
      q: 'A firewall on an embedded Linux device has a complete default-deny rule set written with IPv4-only tooling. A scan over IPv6 shows several open ports. Why?',
      kind: 'concept',
      choices: [
        {
          t: 'IPv6 traffic never passes through the IPv4 rules',
          ok: true,
          why: 'The two address families are filtered separately unless a combined table is used. Services bound to a wildcard address answer on both.',
        },
        {
          t: 'IPv6 encrypts packets, so the firewall cannot read the port numbers',
          why: "IPv6 doesn't encrypt by default. The port numbers are as visible as they are in IPv4.",
        },
        {
          t: 'The scan is wrong, because services bound to 0.0.0.0 are not reachable over IPv6',
          why: 'Services are often bound to the IPv6 wildcard as well, or instead. Many systems also map both families onto one socket.',
        },
        {
          t: 'IPv6 link-local addresses bypass all firewalls, because by design they are never routed',
          why: "Link-local traffic can be filtered like any other traffic. It wasn't filtered here because no rule for that family existed.",
        },
      ],
    },
    {
      q: 'An installer-facing web interface is required on site. Which combination follows the remove–restrict–authenticate order best?',
      kind: 'arch',
      choices: [
        {
          t: 'Wired service port only, TLS, per-device password, login rate limit',
          ok: true,
          why: "It narrows who can reach the interface first, and only then relies on authentication. The credential also isn't shared across the fleet.",
        },
        {
          t: 'All interfaces, HTTP, a strong password shared by all units and known to installers',
          why: 'One unit or one installer is enough to disclose a shared password. HTTP also sends it in the clear to anyone on the network.',
        },
        {
          t: 'All interfaces, TLS, default `admin`/`admin` with a note in the manual to change it',
          why: 'Most units keep the default. The manual is public, so the credential is public too.',
        },
        {
          t: 'Internet-reachable through port forwarding, so installers can prepare the job from the office',
          why: 'This widens reachability to everyone before any other control has been considered. Remote access belongs on an outbound connection.',
        },
      ],
    },
    {
      q: 'Inside one device, the web server and the process that drives the fieldbus are separate. The web server has no permission to open the bus device and sends requests to the control process over a local socket. What does this achieve?',
      kind: 'arch',
      choices: [
        {
          t: 'A defect in the web server yields only the requests the control process accepts',
          ok: true,
          why: "The local interface is a small gateway that can check ranges and rates. So compromising the large network-facing parser doesn't give direct control of the bus.",
        },
        {
          t: 'The web server can no longer be compromised, because it does not touch hardware',
          why: 'Its parsers are as exposed as they were before. What changes is what a compromise can reach.',
        },
        {
          t: 'Nothing, because both processes run on the same processor and share its memory',
          why: 'Under an operating system with memory protection, separate processes have separate address spaces and separate permissions.',
        },
        {
          t: 'Fieldbus frames become authenticated, since they now come from one process',
          why: "The bus itself is unchanged. Other nodes on it still can't verify where a frame came from.",
        },
      ],
    },
  ],
} satisfies Lesson;
