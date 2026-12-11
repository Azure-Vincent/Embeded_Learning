// Shared interface pieces: icons, notifications, confirmation dialogs, empty and loading states.
// Everything here is plain DOM; styles live in css/app.css.
import { h, s, type Child } from './dom.ts';

// 24×24 stroke icons. Each value is a list of SVG path `d` strings.
const PATHS = {
  menu: ['M4 6h16M4 12h16M4 18h16'],
  close: ['M6 6l12 12M18 6L6 18'],
  search: ['M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z', 'M20 20l-4.2-4.2'],
  sun: [
    'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
    'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  ],
  moon: ['M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'],
  auto: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M12 3v18', 'M12 7a5 5 0 0 1 0 10'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  lock: ['M7 11V8a5 5 0 0 1 10 0v3', 'M5 11h14v10H5z'],
  home: ['M4 11l8-7l8 7', 'M6 10v10h12V10'],
  review: ['M4 12a8 8 0 0 1 14-5.3L20 9', 'M20 4v5h-5', 'M20 12a8 8 0 0 1-14 5.3L4 15', 'M4 20v-5h5'],
  target: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z', 'M12 11.5v1'],
  tool: ['M14.5 5.5a4 4 0 0 0 4.9 4.9l-9 9a2 2 0 0 1-2.8-2.8l9-9a4 4 0 0 0-2.1-2.1z'],
  grid: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  notebook: ['M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6z', 'M9 3v18', 'M12 8h3M12 12h3'],
  bookmark: ['M7 3h10v18l-5-4l-5 4z'],
  glossary: ['M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z', 'M5 17a3 3 0 0 1 3-3h9'],
  trouble: ['M12 3l9.5 17H2.5z', 'M12 10v4', 'M12 17v.5'],
  sources: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
  settings: [
    'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z',
    'M19 12a7 7 0 0 0-.1-1.2l2-1.6l-2-3.4l-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1l-2 3.4l2 1.6A7 7 0 0 0 5 12a7 7 0 0 0 .1 1.2l-2 1.6l2 3.4l2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1l2-3.4l-2-1.6c.1-.4.1-.8.1-1.2z',
  ],
  info: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M12 11v6', 'M12 7.5v.5'],
  alert: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M12 7v6', 'M12 16.5v.5'],
  arrowRight: ['M5 12h14', 'M13 6l6 6l-6 6'],
  arrowLeft: ['M19 12H5', 'M11 6l-6 6l6 6'],
  play: ['M8 5v14l11-7z'],
  plus: ['M12 5v14M5 12h14'],
  download: ['M12 4v11', 'M7 10l5 5l5-5', 'M5 20h14'],
  upload: ['M12 20V9', 'M7 14l5-5l5 5', 'M5 4h14'],
  shield: ['M12 3l7 3v5c0 4.6-3 8.3-7 10c-4-1.7-7-5.4-7-10V6z', 'M9 12l2.2 2.2L15 10.5'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
} satisfies Record<string, string[]>;
export type IconName = keyof typeof PATHS;
export type ToastKind = 'ok' | 'bad' | 'info';

export function icon(name: IconName, cls = 'icon'): SVGSVGElement {
  return s(
    'svg',
    {
      class: cls,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    (PATHS[name] || PATHS.info).map((d) => s('path', { d })),
  );
}

// ---- Notifications ---------------------------------------------------------------------------
let tray: HTMLDivElement | undefined;
/** Show a short, non-blocking message. kind: 'ok' | 'bad' | 'info'. Announced to screen readers. */
export function toast(message: string, kind: ToastKind = 'ok', ms = 3200, key: string | null = null): HTMLDivElement {
  if (!tray) {
    tray = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(tray);
  }
  // A notification with the same key replaces the previous one (e.g. repeated theme changes); at most three show.
  if (key) tray.querySelector(`[data-key="${key}"]`)?.remove();
  while (tray.children.length >= 3) tray.firstElementChild?.remove();
  const close = () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 180);
  };
  const el: HTMLDivElement = h(
    'div',
    { class: 'toast ' + kind, dataset: key ? { key } : undefined },
    icon(kind === 'bad' ? 'alert' : kind === 'info' ? 'info' : 'check'),
    h('span', {}, message),
    h('button', { type: 'button', 'aria-label': 'Dismiss notification', onclick: close }, '✕'),
  );
  tray.append(el);
  setTimeout(close, ms);
  return el;
}

// ---- Confirmation dialog ---------------------------------------------------------------------
/** A modal confirmation built on <dialog>. Resolves true when confirmed. Focus returns to the caller. */
export interface ConfirmOptions {
  title?: string;
  body?: string;
  confirm?: string;
  cancel?: string;
  /** Style the confirm button as destructive and put the initial focus on Cancel. */
  danger?: boolean;
}
export function confirmDialog({
  title,
  body = '',
  confirm = 'Confirm',
  cancel = 'Cancel',
  danger = false,
}: ConfirmOptions = {}): Promise<boolean> {
  return new Promise((resolve) => {
    const back = document.activeElement as HTMLElement | null;
    const ok = h('button', { type: 'button', class: 'btn' + (danger ? ' danger solid' : '') }, confirm);
    const no = h('button', { type: 'button', class: 'btn ghost' }, cancel);
    const titleId = 'dlg-' + Math.random().toString(36).slice(2);
    const dlg = h(
      'dialog',
      { class: 'dlg', 'aria-labelledby': titleId },
      h('div', { class: 'dlg-body' }, h('h2', { id: titleId }, title), body ? h('p', {}, body) : null),
      h('div', { class: 'dlg-actions' }, no, ok),
    );
    const done = (v: boolean) => {
      dlg.close();
      dlg.remove();
      back?.focus?.();
      resolve(v);
    };
    ok.onclick = () => done(true);
    no.onclick = () => done(false);
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      done(false);
    });
    document.body.append(dlg);
    if (dlg.showModal) dlg.showModal();
    else dlg.setAttribute('open', '');
    (danger ? no : ok).focus();
  });
}

// ---- Empty and loading states ------------------------------------------------------------------
/** A clear "nothing here yet" panel that says why and what to do next. */
export interface EmptyStateOptions {
  icon?: IconName;
  title: string;
  text?: string;
  actions?: Child[];
}
export function emptyState({ icon: ic = 'info', title, text, actions = [] }: EmptyStateOptions): HTMLDivElement {
  return h(
    'div',
    { class: 'empty-state' },
    icon(ic),
    h('h2', {}, title),
    text ? h('p', {}, text) : null,
    actions.length ? h('div', { class: 'row' }, actions) : null,
  );
}
export const loading = (label = 'Loading…'): HTMLDivElement =>
  h('div', { class: 'loading', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), label);
