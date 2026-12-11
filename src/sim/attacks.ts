// Pure, test-covered models behind the security widgets. Every model is a teaching abstraction of a
// well-known vulnerability CLASS and its countermeasure; parameters are illustrative, not a real device.
// Nothing here attacks real hardware. Each model is built so the learner can see the weakness and then
// watch the same procedure fail once the documented defence is switched on.

// ---------------------------------------------------------------------------
// Fixed-width integer arithmetic (integer-overflow widget)
// ---------------------------------------------------------------------------
export type IntType = 'u8' | 'u16' | 'u32' | 'i8' | 'i16' | 'i32';
export const WIDTHS: Record<IntType, readonly [bits: number, signed: boolean]> = {
  u8: [8, false],
  u16: [16, false],
  u32: [32, false],
  i8: [8, true],
  i16: [16, true],
  i32: [32, true],
};
export function wrap(value: number, type: IntType): number {
  const [bits, signed] = WIDTHS[type];
  const mod = 2 ** bits;
  let v = ((value % mod) + mod) % mod; // reduce to [0, 2^bits)
  if (signed && v >= mod / 2) v -= mod; // reinterpret high half as negative
  return v;
}
export const asUnsigned = (value: number, type: IntType): number => {
  const [bits] = WIDTHS[type];
  const mod = 2 ** bits;
  return ((value % mod) + mod) % mod;
};
/** What the device decided for one "offset + len" bounds check, and what the copy then did. */
export interface LengthCheckResult {
  sum: number;
  accepted: boolean;
  overflow: boolean;
  bytesCopied: number;
  wrote: number;
}
/** The classic "offset + len" bounds check done in a narrow unsigned type. Returns what the DEVICE decides. */
export function lengthCheck(offset: number, len: number, bufSize: number, type: IntType = 'u16'): LengthCheckResult {
  const sum = wrap(offset + len, type); // wraps on a real device
  const accepted = sum <= bufSize; // the naive check
  const bytesCopied = len; // memcpy uses the true len regardless
  return {
    sum,
    accepted,
    overflow: accepted && offset + len > bufSize,
    bytesCopied,
    wrote: accepted ? offset + len : 0,
  };
}
export interface AllocSizeResult {
  product: number;
  allocated: number;
  needed: number;
  undersized: boolean;
}
/** count * size for an allocation, with wraparound. */
export function allocSize(count: number, size: number, type: IntType = 'u32'): AllocSizeResult {
  const product = wrap(count * size, type);
  return { product, allocated: product, needed: count * size, undersized: product < count * size };
}

// ---------------------------------------------------------------------------
// Adjacent-memory corruption (stack-smash widget). A descending stack holds, from low to high address:
// buf[0..n-1], a one-byte `authorized` flag, saved FP (4 bytes), return address (4 bytes).
// Writing more than n bytes into buf spills into the neighbours, exactly as on a real 32-bit target.
// ---------------------------------------------------------------------------
export type StackRegionName = 'buf' | 'canary' | 'authorized' | 'saved_fp' | 'return_addr';
export interface StackRegion {
  name: StackRegionName;
  addr: number;
  size: number;
}
export interface StackFrame {
  base: number;
  bufLen: number;
  regions: StackRegion[];
  total: number;
}
export interface CopyOptions {
  canary?: boolean;
  bounds?: boolean;
}
export interface CopyResult {
  bytesWritten: number;
  overran: boolean;
  authorized: boolean;
  retAddr: number;
  /** null only if the canary region is missing from the layout, which the built-in layouts never allow. */
  canaryIntact: boolean | null;
  aborted: boolean;
  boundsLimited: boolean;
  /** The frame the bytes actually went into: the canary layout when the canary is enabled. */
  layout: StackFrame;
}
export function stackFrame(bufLen = 8): StackFrame {
  // addresses are illustrative; layout order is what matters
  const base = 0x20001000;
  return {
    base,
    bufLen,
    regions: [
      { name: 'buf', addr: base, size: bufLen },
      { name: 'authorized', addr: base + bufLen, size: 1 },
      { name: 'saved_fp', addr: base + bufLen + 1, size: 4 },
      { name: 'return_addr', addr: base + bufLen + 5, size: 4 },
    ],
    total: bufLen + 9,
  };
}
/** Copy `input` bytes into the frame with NO bounds check and report what got clobbered. */
export function unsafeCopy(
  frame: StackFrame,
  input: ArrayLike<number>,
  { canary = false, bounds = false }: CopyOptions = {},
): CopyResult {
  const canaryVal = canary ? [0xde, 0xc0, 0xad, 0x0b] : null;
  // place a canary between buf and authorized when enabled (shifts neighbours up)
  const layout = canary ? stackFrameWithCanary(frame.bufLen) : frame;
  const buf = new Uint8Array(layout.total);
  const n = bounds ? Math.min(input.length, frame.bufLen) : input.length;
  for (let i = 0; i < n; i++) {
    if (i >= buf.length) break; // ran off the whole frame
    buf[i] = input[i] & 0xff;
  }
  const read = (name: StackRegionName): number[] | null => {
    const r = layout.regions.find((x) => x.name === name);
    if (!r) return null;
    const off = r.addr - layout.base;
    return Array.from(buf.slice(off, off + r.size));
  };
  const authorized = (read('authorized') || [0])[0] !== 0;
  const retBytes = read('return_addr') || [0, 0, 0, 0];
  const retAddr = retBytes[0] | (retBytes[1] << 8) | (retBytes[2] << 16) | (retBytes[3] << 24); // little-endian
  const canaryBytes = canary ? read('canary') : null;
  // canaryVal is non-null whenever `canary` is set, which is the only case that reaches the right-hand side
  const canaryIntact = !canary || (canaryBytes && canaryVal!.every((b, i) => b === canaryBytes[i]));
  return {
    bytesWritten: n,
    overran: n > frame.bufLen,
    authorized,
    retAddr: retAddr >>> 0,
    canaryIntact,
    aborted: canary && !canaryIntact,
    boundsLimited: bounds && input.length > frame.bufLen,
    layout,
  };
}
function stackFrameWithCanary(bufLen: number): StackFrame {
  const base = 0x20001000;
  return {
    base,
    bufLen,
    regions: [
      { name: 'buf', addr: base, size: bufLen },
      { name: 'canary', addr: base + bufLen, size: 4 },
      { name: 'authorized', addr: base + bufLen + 4, size: 1 },
      { name: 'saved_fp', addr: base + bufLen + 5, size: 4 },
      { name: 'return_addr', addr: base + bufLen + 9, size: 4 },
    ],
    total: bufLen + 13,
  };
}
export const UNLOCK_ADDR = 0x08000461,
  DENY_ADDR = 0x08000435; // illustrative function addresses (Thumb bit set)

// ---------------------------------------------------------------------------
// Timing side channel (timing-attack widget). A byte-by-byte compare that returns early leaks, through
// its run time, how many leading bytes matched. We model time as base + perByte*matches + noise.
// ---------------------------------------------------------------------------
export interface CompareOptions {
  constantTime?: boolean;
  base?: number;
  perByte?: number;
  noise?: number;
  rng?: () => number;
}
export interface CompareResult {
  time: number;
  matches: number;
  ok: boolean;
}
export function compareTime(
  secret: readonly number[],
  guess: readonly number[],
  { constantTime = false, base = 100, perByte = 8, noise = 0, rng = Math.random }: CompareOptions = {},
): CompareResult {
  let matches = 0,
    acc = 0;
  for (let i = 0; i < secret.length; i++) {
    const eq = guess[i] === secret[i];
    if (constantTime) {
      acc |= guess[i] ^ (secret[i] ?? 0);
      matches = secret.length;
    } // always full scan
    else {
      if (!eq) break;
      matches++;
    }
  }
  const ok = constantTime
    ? acc === 0 && guess.length === secret.length
    : matches === secret.length && guess.length === secret.length;
  const gauss = noise ? (rng() + rng() + rng() - 1.5) * noise : 0;
  const time = base + perByte * (constantTime ? secret.length : matches) + gauss;
  return { time, matches, ok };
}
export interface RecoverOptions extends CompareOptions {
  samples?: number;
  candidates?: number[];
}
export interface RecoverResult {
  best: number;
  /** Mean time per candidate, slowest first. */
  means: { c: number; mean: number }[];
  confident: boolean;
}
/** Recover one secret byte at `position` (earlier bytes known) by measuring mean time per candidate. */
export function recoverByte(
  secret: readonly number[],
  known: readonly number[],
  position: number,
  opts: RecoverOptions = {},
): RecoverResult {
  const samples = opts.samples || 30,
    candidates = opts.candidates || Array.from({ length: 10 }, (_, d) => d);
  const means = candidates.map((c) => {
    const guess = known.concat(c, new Array(secret.length - position - 1).fill(0));
    let sum = 0;
    for (let s = 0; s < samples; s++) sum += compareTime(secret, guess, opts).time;
    return { c, mean: sum / samples };
  });
  means.sort((a, b) => b.mean - a.mean);
  return { best: means[0].c, means, confident: means[0].mean - means[1].mean > (opts.perByte || 8) * 0.4 };
}

// ---------------------------------------------------------------------------
// Fault injection against a boot-time check (glitch-sim widget). The signature-verify branch runs in a
// narrow instruction window; a glitch landing in that window, with adequate width, may skip the branch.
// Outcomes and probabilities are INVENTED for teaching and labelled as such in the widget.
// ---------------------------------------------------------------------------
export type GlitchDefence = 'none' | 'double-check' | 'random-delay';
export interface GlitchOptions {
  windowStart?: number;
  windowEnd?: number;
  defence?: GlitchDefence;
  rng?: () => number;
}
/** Only a bypass boots the unsigned image; every other outcome leaves the device not booted. */
export type GlitchResult =
  | { outcome: 'bypass'; booted: true; note: string }
  | { outcome: 'reset' | 'caught' | 'missed' | 'noeffect'; booted: false; note: string };
export type GlitchOutcome = GlitchResult['outcome'];
export function glitchAttempt(
  offset: number,
  width: number,
  { windowStart = 40, windowEnd = 52, defence = 'none', rng = Math.random }: GlitchOptions = {},
): GlitchResult {
  const inWindow = offset >= windowStart && offset <= windowEnd;
  const widthOk = width >= 2 && width <= 8;
  let pGlitch = inWindow && widthOk ? 0.35 - Math.abs(offset - (windowStart + windowEnd) / 2) * 0.03 : 0.0;
  pGlitch = Math.max(0, pGlitch);
  const pBrown = width > 8 ? Math.min(0.9, (width - 8) * 0.15) : 0.02; // too wide -> brown-out reset
  const r = rng();
  if (r < pBrown)
    return {
      outcome: 'reset',
      booted: false,
      note: 'Brown-out reset: the glitch was too wide and the core reset cleanly.',
    };
  if (r < pBrown + pGlitch) {
    if (defence === 'double-check') {
      // both of two independent checks must be skipped
      return rng() < pGlitch
        ? { outcome: 'bypass', booted: true, note: 'Both redundant checks were skipped — defence defeated this time.' }
        : {
            outcome: 'caught',
            booted: false,
            note: 'One check was skipped but the second, differently-encoded check still failed closed.',
          };
    }
    if (defence === 'random-delay')
      return {
        outcome: 'missed',
        booted: false,
        note: 'Jitter moved the vulnerable instruction; the glitch missed the window.',
      };
    return { outcome: 'bypass', booted: true, note: 'The verify branch was skipped — the unsigned image booted.' };
  }
  return { outcome: 'noeffect', booted: false, note: 'No effect: the check ran normally and rejected the image.' };
}
export interface GlitchSweepOptions extends GlitchOptions {
  offsets?: number[];
  widths?: number[];
}
export interface GlitchSweep {
  offsets: number[];
  widths: number[];
  /** Bypass rate 0..1, indexed [width][offset]. */
  grid: number[][];
}
/** Sweep offset x width and return a success-rate grid for the heat map. */
export function glitchSweep(opts: GlitchSweepOptions = {}, trials = 40): GlitchSweep {
  const offsets = opts.offsets || Array.from({ length: 24 }, (_, i) => 28 + i);
  const widths = opts.widths || Array.from({ length: 12 }, (_, i) => i + 1);
  let rngState = 123456789;
  const rng = () => {
    rngState = (Math.imul(rngState, 1103515245) + 12345) >>> 0;
    return rngState / 2 ** 32;
  };
  return {
    offsets,
    widths,
    grid: widths.map((w) =>
      offsets.map((o) => {
        let hits = 0;
        for (let t = 0; t < trials; t++) if (glitchAttempt(o, w, { ...opts, rng }).outcome === 'bypass') hits++;
        return hits / trials;
      }),
    ),
  };
}

// ---------------------------------------------------------------------------
// Rolling authentication (replay-attack widget). Pure logic; the widget wraps real HMAC via WebCrypto.
// ---------------------------------------------------------------------------
export type LockDefence = 'none' | 'counter' | 'nonce';
export interface Lock {
  defence: LockDefence;
  counter: number;
  window: number;
  usedNonces: Set<number>;
  /** The challenge the lock last issued and has not yet seen answered. */
  lastNonce: number | null;
}
/** The freshness fields of a message. Which one is present depends on the protocol version. */
export interface LockMessage {
  counter?: number;
  nonce?: number;
}
export interface LockResult {
  accepted: boolean;
  reason: string;
}
export function makeLock(defence: LockDefence = 'none'): Lock {
  return { defence, counter: 0, window: 16, usedNonces: new Set(), lastNonce: null };
}
/** Decide whether the lock accepts a message. `verifyMac` is supplied by the widget (true if the MAC is valid). */
export function lockAccept(lock: Lock, msg: LockMessage, verifyMac: boolean): LockResult {
  if (!verifyMac) return { accepted: false, reason: 'MAC invalid — message not authentic.' };
  if (lock.defence === 'none')
    return { accepted: true, reason: 'MAC valid. No freshness check, so a recorded message is accepted again.' };
  if (lock.defence === 'counter') {
    if (msg.counter !== undefined && msg.counter > lock.counter && msg.counter <= lock.counter + lock.window) {
      lock.counter = msg.counter;
      return {
        accepted: true,
        reason: `Counter ${msg.counter} is ahead of ${lock.counter - (msg.counter - lock.counter)} and inside the window.`,
      };
    }
    return {
      accepted: false,
      reason: `Counter ${msg.counter} is not newer than the last accepted value — replay rejected.`,
    };
  }
  if (lock.defence === 'nonce') {
    if (msg.nonce !== lock.lastNonce)
      return { accepted: false, reason: 'This response does not answer the current challenge nonce.' };
    lock.lastNonce = null;
    return {
      accepted: true,
      reason: 'The response is a MAC over the fresh nonce the lock just issued — replay cannot answer a new challenge.',
    };
  }
  return { accepted: false, reason: 'unknown defence' };
}

// ---------------------------------------------------------------------------
// Secure-boot chain of trust (secure-boot-chain widget). Each stage carries bytes, a signature validity
// flag (the widget computes the real SHA-256 for display; signature validity is modelled) and a version.
// ---------------------------------------------------------------------------
export type BootStageName = 'ROM' | 'bootloader' | 'app';
export interface BootStage {
  name: BootStageName;
  tampered?: boolean;
  signedWithWrongKey?: boolean;
  version?: number | null;
}
/** Anti-rollback needs a minimum version to compare against, so the two are required together. */
export type BootConfig = { secureBoot: boolean } & (
  | { antiRollback?: false; minVersion?: number }
  | { antiRollback: true; minVersion: number }
);
export interface BootLogEntry {
  stage: BootStageName;
  ok: boolean;
  msg: string;
}
export type BootResult =
  | { booted: true; log: BootLogEntry[]; stoppedAt: null }
  | { booted: false; log: BootLogEntry[]; stoppedAt: BootStageName };
export function bootChain(stages: readonly BootStage[], cfg: BootConfig): BootResult {
  // stages: [{name, tampered, signedWithWrongKey, version}], cfg: {secureBoot, antiRollback, minVersion}
  const log: BootLogEntry[] = [];
  for (const st of stages) {
    if (st.name !== 'ROM' && cfg.secureBoot) {
      if (st.tampered) {
        log.push({ stage: st.name, ok: false, msg: 'hash of image does not match the signed digest — stop.' });
        return { booted: false, log, stoppedAt: st.name };
      }
      if (st.signedWithWrongKey) {
        log.push({
          stage: st.name,
          ok: false,
          msg: 'signature does not verify against the trusted public key — stop.',
        });
        return { booted: false, log, stoppedAt: st.name };
      }
    } else if (st.name !== 'ROM' && !cfg.secureBoot && (st.tampered || st.signedWithWrongKey)) {
      log.push({ stage: st.name, ok: true, msg: 'secure boot disabled: image accepted WITHOUT verification.' });
    }
    if (cfg.antiRollback && st.version != null && st.version < cfg.minVersion) {
      log.push({
        stage: st.name,
        ok: false,
        msg: `version ${st.version} is below the anti-rollback minimum ${cfg.minVersion} — stop.`,
      });
      return { booted: false, log, stoppedAt: st.name };
    }
    log.push({
      stage: st.name,
      ok: true,
      msg: st.name === 'ROM' ? 'immutable boot ROM runs and checks the next stage.' : 'verified, executing.',
    });
  }
  return { booted: true, log, stoppedAt: null };
}
