// Integrity checks used by the packet tools. Bitwise reference implementations: slow, but each line maps onto
// the shift register a learner sees in the stepper. All functions take an array-like of byte values (0..255).

/** Additive checksum: sum of all bytes modulo 256. */
/** Any array-like of byte values: number[], Uint8Array, … */
export type ByteSource = ArrayLike<number> & Iterable<number>;

/** One operation of the bitwise CRC-8, as shown by the stepper. */
export interface Crc8LoadStep {
  phase: 'load';
  byteIndex: number;
  byte: number;
  bit: -1;
  before: number;
  after: number;
  msb: number;
  xored: boolean;
}
export interface Crc8ShiftStep {
  phase: 'shift';
  byteIndex: number;
  byte: number;
  /** 0..7: which shift of this byte. */
  bit: number;
  before: number;
  /** Register after the shift, before the polynomial is (maybe) XORed in. */
  shifted: number;
  after: number;
  msb: number;
  xored: boolean;
}
export type Crc8Step = Crc8LoadStep | Crc8ShiftStep;

export type CheckKind = 'none' | 'sum' | 'xor' | 'crc8' | 'crc16';
export interface CheckDef {
  title: string;
  /** Number of check bytes on the wire. */
  size: number;
  fn: (bytes: ByteSource) => number;
}

export function sum8(bytes: ByteSource): number {
  let s = 0;
  for (const b of bytes) s = (s + (b & 0xff)) & 0xff;
  return s;
}

/** XOR of all bytes (longitudinal redundancy check). */
export function xor8(bytes: ByteSource): number {
  let x = 0;
  for (const b of bytes) x ^= b & 0xff;
  return x;
}

export const CRC8_POLY = 0x07; // x^8 + x^2 + x + 1 (the x^8 term is the bit shifted out)

/** CRC-8 (poly 0x07, init 0x00, no reflection, no final XOR). Check value for "123456789" is 0xF4. */
export function crc8(bytes: ByteSource, init = 0x00): number {
  let crc = init & 0xff;
  for (const b of bytes) {
    crc ^= b & 0xff;
    for (let i = 0; i < 8; i++) crc = crc & 0x80 ? ((crc << 1) ^ CRC8_POLY) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF, no reflection, no final XOR). Check value 0x29B1. */
export function crc16ccitt(bytes: ByteSource, init = 0xffff): number {
  let crc = init & 0xffff;
  for (const b of bytes) {
    crc ^= (b & 0xff) << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

/** CRC-32 (IEEE 802.3: reflected poly 0xEDB88320, init and final XOR 0xFFFFFFFF). Check value 0xCBF43926. */
export function crc32(bytes: ByteSource): number {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b & 0xff;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * CRC-8 one operation at a time, for visualisation. Each byte produces one 'load' step (register ^= byte) followed
 * by eight 'shift' steps. Every step records the register before and after, and for shifts the bit that fell out of
 * the top (`msb`) and whether the polynomial was XORed in (`xored`). The last step's `after` equals crc8(bytes).
 */
export function crc8Steps(bytes: readonly number[] | Uint8Array, init = 0x00): Crc8Step[] {
  const steps: Crc8Step[] = [];
  let crc = init & 0xff;
  bytes.forEach((raw: number, byteIndex: number) => {
    const byte = raw & 0xff;
    const loaded = crc ^ byte;
    steps.push({ phase: 'load', byteIndex, byte, bit: -1, before: crc, after: loaded, msb: 0, xored: false });
    crc = loaded;
    for (let bit = 0; bit < 8; bit++) {
      const msb = (crc >> 7) & 1;
      const shifted = (crc << 1) & 0xff;
      const after = msb ? shifted ^ CRC8_POLY : shifted;
      steps.push({ phase: 'shift', byteIndex, byte, bit, before: crc, shifted, after, msb, xored: !!msb });
      crc = after;
    }
  });
  return steps;
}

/** The checks a frame can carry. `size` is the number of check bytes on the wire (CRC-16 is sent high byte first). */
export const CHECKS: Record<CheckKind, CheckDef> = {
  none: { title: 'None', size: 0, fn: () => 0 },
  sum: { title: 'Additive checksum', size: 1, fn: sum8 },
  xor: { title: 'XOR (LRC)', size: 1, fn: xor8 },
  crc8: { title: 'CRC-8', size: 1, fn: crc8 },
  crc16: { title: 'CRC-16/CCITT-FALSE', size: 2, fn: crc16ccitt },
};

/** Check value as wire bytes, most significant first. */
export function checkBytes(kind: CheckKind, bytes: ByteSource): number[] {
  const c: CheckDef | undefined = CHECKS[kind];
  if (!c || !c.size) return [];
  const v = c.fn(bytes);
  return c.size === 2 ? [(v >> 8) & 0xff, v & 0xff] : [v & 0xff];
}
