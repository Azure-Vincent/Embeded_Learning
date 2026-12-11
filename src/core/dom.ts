// Tiny DOM helpers. No framework: the whole app is plain ES modules.

/** Anything that can be appended to an element. Nested arrays are flattened; null, undefined and false are skipped. */
export type Child = Node | string | number | boolean | null | undefined | Child[];
/** An event listener that may declare a narrower event type than Event (for example KeyboardEvent). */
export type Handler<E extends Event = Event> = { bivarianceHack(e: E): void }['bivarianceHack'];
export type AttrValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | Handler
  | Partial<CSSStyleDeclaration>
  | Record<string, string | number | undefined>;
/**
 * Attributes for h() and s(). Special keys for h(): `class`, `html` (innerHTML), `style` (object), `dataset`,
 * `on<event>` (listener), and the properties `value`, `checked`, `disabled`, `selected`. Everything else is set as
 * an attribute; null, undefined and false are skipped and true becomes an empty attribute.
 */
export type Attrs = Record<string, AttrValue>;

const SVG_NS = 'http://www.w3.org/2000/svg';

export function h(tag: 'svg', attrs?: Attrs | null, ...kids: Child[]): SVGSVGElement;
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Attrs | null,
  ...kids: Child[]
): HTMLElementTagNameMap[K];
export function h(tag: string, attrs?: Attrs | null, ...kids: Child[]): HTMLElement;
export function h(tag: string, attrs?: Attrs | null, ...kids: Child[]): HTMLElement | SVGElement {
  const el: HTMLElement | SVGElement =
    tag === 'svg' || (attrs && attrs.xmlns) ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  if (attrs)
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.setAttribute('class', String(v));
      else if (k === 'html') el.innerHTML = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected')
        (el as unknown as Record<string, unknown>)[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  append(el, kids);
  return el;
}
export function append<T extends Element | DocumentFragment>(el: T, kids: Child[]): T {
  for (const k of kids.flat(Infinity as 20) as Exclude<Child, Child[]>[]) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}
/** SVG element helper: s('rect', {x:0,...}) */
export function s<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Attrs | null,
  ...kids: Child[]
): SVGElementTagNameMap[K];
export function s(tag: string, attrs?: Attrs | null, ...kids: Child[]): SVGElement;
export function s(tag: string, attrs?: Attrs | null, ...kids: Child[]): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs)
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, String(v));
    }
  append(el, kids);
  return el;
}
export const clear = <T extends Element>(el: T): T => {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
};
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (t: unknown): string => String(t).replace(/[&<>"]/g, (c) => ESCAPES[c]);
/** Format a number with an SI prefix: fmtSI(0.0047,'A') -> "4.7 mA" */
export function fmtSI(v: number, unit = '', digits = 3): string {
  if (!isFinite(v)) return '∞ ' + unit;
  if (v === 0) return '0 ' + unit;
  const p: [number, string][] = [
    [1e9, 'G'],
    [1e6, 'M'],
    [1e3, 'k'],
    [1, ''],
    [1e-3, 'm'],
    [1e-6, 'µ'],
    [1e-9, 'n'],
    [1e-12, 'p'],
  ];
  const a = Math.abs(v);
  for (const [m, s] of p) if (a >= m * 0.9995) return +(v / m).toPrecision(digits) + ' ' + s + unit;
  return v.toExponential(2) + ' ' + unit;
}
export const hex = (n: number, w = 8): string => '0x' + (n >>> 0).toString(16).toUpperCase().padStart(w, '0');
