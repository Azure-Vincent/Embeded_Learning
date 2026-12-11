import { h, s as svg, clear, append, type Child } from './core/dom.ts';
import { md, inline } from './core/md.ts';
import { store, PASS, INTERVALS, type TextSize, type Theme } from './core/store.ts';
import * as C from './core/curriculum.ts';
import { renderBlocks, renderLab, quiz, question } from './core/render.ts';
import { practiceLabel } from './core/keys.ts';
import { WIDGETS, mountWidget, isWidgetName, type WidgetMeta } from './widgets/registry.ts';
import { icon, toast, confirmDialog, emptyState, type IconName } from './core/ui.ts';
import { DEFINITION, DOMAINS, TIERS } from './content/defense/map.ts';
import { layout as layoutPath, edgePath } from './core/pathlayout.ts';
import type { Block, QuestionKind, Section, Track } from './core/types.ts';

// The elements looked up by id or class in this file are part of index.html, so the lookups cannot fail.
const main = document.getElementById('main') as HTMLElement;
const nav = document.getElementById('nav') as HTMLElement;
const pct = (x: number): string => Math.round(x * 100) + '%';
const go = (hash: string) => (location.hash = hash);
const meter = (v: number, label?: string) =>
  h(
    'div',
    { class: 'meter', role: 'img', 'aria-label': `${label || ''} ${pct(v)}` },
    h('span', { style: { width: pct(v) } }),
  );

function applyTextSize(): void {
  const z = store.s.settings.textSize || 'm';
  if (z === 'm') document.documentElement.removeAttribute('data-text');
  else document.documentElement.dataset.text = z;
}
const THEMES: Record<Theme, string> = { auto: 'Auto (matches your system)', light: 'Light', dark: 'Dark' };
function applyTheme(): void {
  const t = store.s.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    clear(btn).append(icon(t === 'dark' ? 'moon' : t === 'light' ? 'sun' : 'auto'));
    btn.setAttribute('aria-label', `Theme: ${THEMES[t]}. Change theme`);
    btn.title = `Theme: ${THEMES[t]}`;
  }
}
const badge = (text: string, kind = '', ic: IconName | null = null) =>
  h('span', { class: 'badge' + (kind ? ' ' + kind : '') }, ic ? icon(ic) : null, text);

type NavItem = [route: string, title: string, icon: IconName, tip: string];
const NAV_GROUPS: [group: string, items: NavItem[]][] = [
  [
    'Study',
    [
      ['review', 'Review', 'review', 'Questions from lessons you have mastered, at growing intervals'],
      ['practice', 'Practice', 'target', 'Every exercise and tool challenge in one list'],
    ],
  ],
  [
    'Your record',
    [
      ['skills', 'Skills matrix', 'grid', 'What you have demonstrated, and with what evidence'],
      ['notebook', 'Lab notebook', 'notebook', 'Your notes, measurements and observations'],
      ['bookmarks', 'Bookmarks', 'bookmark', 'Pages and terms you marked'],
    ],
  ],
  [
    'Reference',
    [
      ['workbench', 'Workbench tools', 'tool', 'All simulators and calculators, usable on their own'],
      ['glossary', 'Glossary', 'glossary', 'Definitions of every term in the course'],
      ['troubleshooting', 'Troubleshooting', 'trouble', 'Find a fault from the symptom you see'],
      ['references', 'Primary sources', 'sources', 'Datasheets, standards and competition documents'],
    ],
  ],
];
function renderNav(): void {
  const due = C.reviewDue().length;
  const cur = location.hash.split('/')[2],
    route0 = location.hash.split('/')[1] || '';
  const passed = C.sections.filter(C.sectionPassed).length;
  const link = (href: string, on: boolean, kids: Child, title?: string) =>
    h(
      'a',
      { class: 'navlink' + (on ? ' on' : ''), href, title: title || null, 'aria-current': on ? 'page' : null },
      kids,
    );
  append(clear(nav), [
    link('#/', !route0, [icon('home', 'nico'), h('span', { class: 'lbl' }, 'Dashboard')]),
    link(
      '#/defense',
      route0 === 'defense',
      [icon('shield', 'nico'), h('span', { class: 'lbl' }, 'Embedded Defense map')],
      'The course focus: seven domains and where each is taught',
    ),
    h(
      'div',
      { class: 'navhead' },
      'Curriculum',
      h('small', { title: 'Sections demonstrated' }, `${passed}/${C.sections.length}`),
    ),
    C.sections.map((sec, i) => {
      const p = C.sectionProgress(sec),
        locked = C.isLocked(sec),
        on = ['section', 'lesson', 'lab', 'checkpoint'].includes(route0) && cur === sec.id;
      const st = locked
        ? [icon('lock'), h('span', { class: 'sr-only' }, 'locked')]
        : p.pct >= 1
          ? [icon('check'), h('span', { class: 'sr-only' }, 'complete')]
          : p.pct > 0
            ? pct(p.pct)
            : '';
      return h(
        'a',
        {
          class: 'navlink sec' + (on ? ' on' : '') + (locked ? ' locked' : ''),
          href: '#/section/' + sec.id,
          'aria-current': on ? 'page' : null,
          title: locked
            ? 'Locked until you demonstrate: ' +
              C.missingPrereqs(sec)
                .map((r) => r.title)
                .join(', ')
            : sec.tagline || '',
        },
        h('span', { class: 'pin' }, String(i + 1).padStart(2, '0')),
        h('span', { class: 'lbl' }, sec.title),
        h('span', { class: 'st' }, st),
      );
    }),
    NAV_GROUPS.map(([group, items]) => [
      h('div', { class: 'navhead' }, group),
      items.map(([r, t, ic, tip]) =>
        link(
          '#/' + r,
          route0 === r,
          [
            icon(ic, 'nico'),
            h('span', { class: 'lbl' }, t),
            r === 'review' && due
              ? h(
                  'span',
                  { class: 'due-pill' },
                  h('span', { 'aria-hidden': 'true' }, due),
                  h('span', { class: 'sr-only' }, `${due} due`),
                )
              : null,
          ],
          tip,
        ),
      ),
    ]),
    h('div', { class: 'navsep' }),
    link(
      '#/settings',
      route0 === 'settings',
      [icon('settings', 'nico'), h('span', { class: 'lbl' }, 'Settings')],
      'Theme, review mode and your data',
    ),
  ]);
}

function page(title: string, lead: string | null | undefined, ...kids: Child[]): void {
  // `Infinity as 20`: flat() is typed for a literal depth only; the result has no nested arrays left
  kids = (kids.flat(Infinity as 20) as Exclude<Child, Child[]>[]).filter((k) => k != null && k !== false);
  // Breadcrumbs belong above the title, so "where am I" is answered before "what is this".
  const crumb = kids[0] instanceof Element && kids[0].matches('nav.crumbs') ? kids.shift() : null;
  main.classList.remove('wide');
  append(clear(main), [
    h(
      'header',
      { class: 'pagehead' },
      crumb,
      h('h1', {}, title),
      lead ? h('p', { class: 'lead', html: inline(lead) }) : null,
    ),
    kids,
  ]);
  document.title = title + ' — Mitre Prep Tool';
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
const crumbs = (...items: [label: string, href?: string][]) =>
  h(
    'nav',
    { class: 'crumbs', 'aria-label': 'Breadcrumb' },
    items.flatMap((it, i) => [
      i ? h('span', { class: 'sep', 'aria-hidden': 'true' }, '/') : null,
      it[1] ? h('a', { href: it[1] }, it[0]) : h('span', { 'aria-current': 'page' }, it[0]),
    ]),
  );

// ---- Dashboard -----------------------------------------------------------
function dashboard(): void {
  const next = C.nextUp(),
    prof = C.trackProficiency(),
    ready = C.competitionReadiness();
  const totalL = C.sections.reduce((a, x) => a + (x.lessons?.length || 0), 0),
    mast = C.sections.reduce((a, x) => a + (x.lessons || []).filter(C.lessonMastered).length, 0);
  const totalLabs = C.sections.reduce((a, x) => a + (x.labs?.length || 0), 0),
    labsDone = C.sections.reduce((a, x) => a + (x.labs || []).filter(C.labDone).length, 0);
  const hwLabs = Object.values(store.s.labs).filter((l) => l.done && l.mode === 'hardware').length;
  const scores = Object.values(store.s.lessons).map((l) => l.best);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  page(
    'Embedded systems and embedded defense',
    'From Ohm’s law to designing, hardening, monitoring and defending a real embedded system. Progress here is earned by passing assessments and building labs, not by scrolling.',
    welcomePanel(),
    next
      ? h(
          'section',
          { class: 'next', 'aria-label': 'Continue where the course says to go next' },
          h(
            'div',
            {},
            h('div', { class: 'tag' }, scores.length ? 'Continue' : 'Start here'),
            h('h2', {}, next.lesson ? next.lesson.title : next.lab.title),
            h(
              'p',
              { class: 'muted' },
              `${next.sec.title} · ${next.lesson ? 'lesson' : 'laboratory'}` +
                (next.lesson?.minutes ? ` · about ${next.lesson.minutes} min` : ''),
            ),
          ),
          h(
            'a',
            {
              class: 'btn',
              href: next.lesson ? `#/lesson/${next.sec.id}/${next.lesson.id}` : `#/lab/${next.sec.id}/${next.lab.id}`,
            },
            next.lesson ? 'Open lesson' : 'Open lab',
            icon('arrowRight'),
          ),
        )
      : h('section', { class: 'next' }, h('h2', {}, 'Everything unlocked is complete.')),
    h(
      'section',
      { class: 'stats' },
      [
        ['Lessons mastered', `${mast} / ${totalL}`],
        ['Labs completed', `${labsDone} / ${totalLabs}`],
        ['Labs verified on hardware', hwLabs],
        ['Average assessment score', scores.length ? pct(avg) : '—'],
      ].map(([k, v]) => h('div', { class: 'stat' }, h('div', { class: 'v' }, v), h('div', { class: 'k' }, k))),
    ),
    reviewPanel(),
    h(
      'section',
      { class: 'cols2' },
      h(
        'div',
        { class: 'panel' },
        h('h2', {}, 'Proficiency'),
        h(
          'p',
          { class: 'muted' },
          'Average demonstrated level across each track’s skills. Reading alone does not move these.',
        ),
        (
          [
            ['programming', 'Programming'],
            ['hardware', 'Hardware'],
            ['security', 'Security'],
          ] satisfies [Track, string][]
        ).map(([k, t]) =>
          h(
            'div',
            { class: 'profrow' },
            h('span', {}, t),
            meter(prof[k] || 0, t),
            h('span', { class: 'num' }, pct(prof[k] || 0)),
          ),
        ),
        h('h3', { class: 'subhead' }, 'First-attempt accuracy by question type'),
        Object.keys(store.s.kinds).length
          ? (
              [
                ['concept', 'Concepts'],
                ['code', 'Code reading'],
                ['circuit', 'Circuit analysis'],
                ['arch', 'Architecture'],
                ['security', 'Security reasoning'],
              ] satisfies [QuestionKind, string][]
            ).map(([k, t]) => {
              const v = store.s.kinds[k];
              return h(
                'div',
                { class: 'kindrow' },
                h('span', {}, t),
                v ? meter(v.ok / v.n, t) : h('span', { class: 'muted' }, 'no answers yet'),
                h('span', { class: 'num' }, v ? `${pct(v.ok / v.n)} of ${v.n}` : ''),
              );
            })
          : h(
              'p',
              { class: 'muted' },
              'Appears once you have answered assessment questions. It shows which kind of reasoning to practise.',
            ),
        h(
          'div',
          { class: 'profrow ready' },
          h('span', {}, 'Competition readiness'),
          meter(ready, 'Competition readiness'),
          h('span', { class: 'num' }, pct(ready)),
        ),
        h('p', {}, h('a', { href: '#/skills' }, 'Open the skills matrix')),
      ),
      h(
        'div',
        { class: 'panel' },
        h('h2', {}, 'Recent notebook entries'),
        store.s.notes.length
          ? h(
              'ul',
              { class: 'plain' },
              store.s.notes
                .slice(0, 4)
                .map((n) =>
                  h(
                    'li',
                    {},
                    h('a', { href: '#/notebook' }, n.title || 'Untitled'),
                    h('span', { class: 'muted' }, ' ' + new Date(n.ts).toLocaleDateString()),
                  ),
                ),
            )
          : h(
              'p',
              { class: 'muted' },
              'Nothing yet. Engineers keep notebooks: record what you measured, what surprised you and what you would do differently.',
            ),
        h('p', {}, h('a', { href: '#/notebook' }, 'Open the notebook')),
      ),
    ),
    h(
      'section',
      {},
      h('h2', {}, 'Learning path'),
      h(
        'p',
        { class: 'muted' },
        'Each arrow points from a section to one that builds on it directly. Select a box to open that section.',
      ),
      h(
        'div',
        { class: 'path-legend', 'aria-hidden': 'true' },
        h('span', {}, h('i', { class: 'f' }), 'Demonstrated'),
        h('span', {}, h('i'), 'Open to you now'),
        h('span', {}, h('i', { class: 'l' }), 'Locked'),
      ),
      pathDiagram(),
    ),
    h(
      'section',
      {},
      h('h2', {}, 'Curriculum map'),
      h(
        'p',
        { class: 'muted' },
        'A section unlocks when 80% of the lessons in each prerequisite are mastered, or when you pass that prerequisite’s checkpoint test.',
      ),
      h(
        'div',
        { class: 'secgrid' },
        C.sections.map((sec, i) => {
          const p = C.sectionProgress(sec),
            locked = C.isLocked(sec);
          const state = locked
            ? badge('Locked', 'lock', 'lock')
            : C.sectionPassed(sec)
              ? badge('Demonstrated', 'ok', 'check')
              : p.pct > 0
                ? badge(pct(p.pct) + ' done')
                : null;
          return h(
            'a',
            { class: 'seccard' + (locked ? ' locked' : ''), href: '#/section/' + sec.id },
            h('div', { class: 'top-row' }, h('span', { class: 'pin' }, String(i + 1).padStart(2, '0')), state),
            h('h3', {}, sec.title),
            h('p', {}, sec.tagline || ''),
            meter(p.pct, sec.title + ' progress'),
            h(
              'div',
              { class: 'meta' },
              locked
                ? 'Needs: ' +
                    C.missingPrereqs(sec)
                      .map((r) => r.title)
                      .join(', ')
                : `${p.mastered}/${p.lessons} lessons` + (p.labs ? ` · ${p.labsDone}/${p.labs} labs` : ''),
            ),
          );
        }),
      ),
    ),
  );
}

/** Prerequisite graph of the sections, laid out by depth, coloured by the learner's state. */
function pathDiagram(): HTMLDivElement {
  const W = 168,
    H = 34;
  const {
    width,
    height,
    boxes: pos,
    edges,
  } = layoutPath(
    C.sections.map((x) => ({ id: x.id, requires: x.requires || [] })),
    { W, H },
  );
  const el = svg(
    'svg',
    {
      class: 'pathmap',
      viewBox: `0 0 ${width} ${height}`,
      role: 'group',
      'aria-label': 'Prerequisite map of the course sections',
    },
    svg(
      'defs',
      {},
      svg(
        'marker',
        { id: 'arr', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 6.5, markerHeight: 6.5, orient: 'auto' },
        svg('path', { d: 'M0 0 8 4 0 8z', fill: 'var(--muted)' }),
      ),
    ),
  );
  for (const e of edges)
    el.append(
      svg('path', {
        d: edgePath(e.points),
        fill: 'none',
        stroke: 'var(--muted)',
        'stroke-width': 1.3,
        'marker-end': 'url(#arr)',
        opacity: 0.8,
      }),
    );
  for (const sec of C.sections) {
    const { x, y } = pos[sec.id],
      passed = C.sectionPassed(sec),
      locked = C.isLocked(sec);
    const words = sec.title.split(' '),
      half = Math.ceil(words.length / 2);
    const lines = sec.title.length > 26 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [sec.title];
    const g = svg(
      'a',
      {
        href: '#/section/' + sec.id,
        'aria-label': `${sec.title}: ${passed ? 'demonstrated' : locked ? 'locked' : 'open'}`,
      },
      svg('rect', {
        x,
        y,
        width: W,
        height: H,
        rx: 4,
        fill: passed ? 'var(--mask)' : 'var(--surface)',
        stroke: locked ? 'var(--muted)' : 'var(--mask)',
        'stroke-width': 1.5,
        'stroke-dasharray': locked ? '4 3' : null,
      }),
      lines.map((t, i) =>
        svg(
          'text',
          {
            x: x + W / 2,
            y: y + H / 2 + (lines.length === 1 ? 4 : i * 13 - 2),
            'text-anchor': 'middle',
            'font-size': 12.5,
            fill: passed ? 'var(--mask-ink)' : locked ? 'var(--muted)' : 'var(--ink)',
          },
          t,
        ),
      ),
    );
    el.append(g);
  }
  return h('div', { class: 'pathwrap' }, el);
}

function reviewPanel(): HTMLElement | null {
  const deck = C.reviewDeck(),
    due = deck.filter((c) => c.due <= Date.now()).length,
    last = store.s.last;
  if (!deck.length && !last) return null;
  return h(
    'section',
    { class: 'cols2' },
    h(
      'div',
      { class: 'panel' },
      h('h2', {}, 'Review'),
      deck.length
        ? [
            h(
              'p',
              {},
              due
                ? `${due} question${due === 1 ? ' is' : 's are'} due from lessons you mastered earlier.`
                : `Nothing due. ${deck.length} questions are scheduled.`,
            ),
            h('a', { class: due ? 'btn' : 'btn ghost', href: '#/review' }, due ? 'Review now' : 'Open review'),
          ]
        : h(
            'p',
            { class: 'muted' },
            'Questions join the review deck when you master a lesson, and return at growing intervals.',
          ),
    ),
    last
      ? h(
          'div',
          { class: 'panel' },
          h('h2', {}, 'Where you left off'),
          h('p', {}, last.title),
          h('a', { class: 'btn ghost', href: last.href }, 'Return to it'),
        )
      : null,
  );
}

/** A short orientation for a first visit. Dismissed for good with one click. */
function welcomePanel(): HTMLElement | null {
  if (store.s.settings.welcomeDone || Object.keys(store.s.lessons).length) return null;
  const el = h(
    'section',
    { class: 'panel welcome', 'aria-labelledby': 'welcome-h' },
    h('h2', { id: 'welcome-h' }, 'Getting started'),
    h(
      'ol',
      {},
      h(
        'li',
        {},
        'Work through the ',
        h('strong', {}, 'Curriculum'),
        ' sections in order, from the sidebar (the menu button on a phone). Each one unlocks when you have demonstrated the ones it builds on.',
      ),
      h(
        'li',
        {},
        'In a lesson, predict before you read the answer, try every exercise, then pass the quiz at the end with 80% on first attempts.',
      ),
      h(
        'li',
        {},
        h('strong', {}, 'Review'),
        ' brings mastered questions back over the following weeks; ',
        h('strong', {}, 'Practice'),
        ' lists every exercise; the ',
        h('strong', {}, 'Workbench'),
        ' holds every simulator.',
      ),
      h('li', {}, 'Progress is saved in this browser. Press ', h('kbd', {}, '/'), ' anywhere to search.'),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'iconbtn close',
        'aria-label': 'Dismiss this introduction',
        onclick: () => {
          store.set('welcomeDone', true);
          el.remove();
        },
      },
      icon('close'),
    ),
  );
  return el;
}

// ---- Section ---------------------------------------------------------------
function sectionView(sid: string): void {
  const sec = C.section(sid);
  if (!sec) return notFound();
  const locked = C.isLocked(sec),
    p = C.sectionProgress(sec);
  const kids = [crumbs(['Dashboard', '#/'], [sec.title])];
  if (locked) {
    kids.push(
      h(
        'section',
        { class: 'callout c-warn' },
        h('div', { class: 'tag' }, 'Locked'),
        h('p', {}, 'This section builds directly on material you have not demonstrated yet:'),
        h(
          'ul',
          {},
          C.missingPrereqs(sec).map((r) =>
            h(
              'li',
              {},
              h('a', { href: '#/section/' + r.id }, r.title),
              ' — master its lessons, or ',
              h('a', { href: '#/checkpoint/' + r.id }, 'take its checkpoint test'),
              ' if you already know it.',
            ),
          ),
        ),
        h(
          'p',
          { class: 'muted' },
          'You can read the outline below. Review mode in Settings opens everything, without changing what counts as demonstrated.',
        ),
      ),
    );
  }
  if (sec.intro) kids.push(h('div', { class: 'prose', html: md(sec.intro) }));
  const row = (href: string, title: string, meta: string, state?: Child, cls?: string) =>
    locked
      ? h(
          'div',
          { class: 'item locked' },
          h('span', { class: 'ititle' }, title),
          h('span', { class: 'imeta' }, meta),
          h('span', { class: 'istate' }, badge('Locked', 'lock', 'lock')),
        )
      : h(
          'a',
          { class: 'item ' + (cls || ''), href },
          h('span', { class: 'ititle' }, title),
          h('span', { class: 'imeta' }, meta),
          h('span', { class: 'istate' }, state || null),
        );
  if (sec.lessons?.length)
    kids.push(
      h(
        'section',
        {},
        h('h2', {}, 'Lessons'),
        h(
          'div',
          { class: 'items' },
          sec.lessons.map((l) => {
            const r = store.s.lessons[l.id];
            const pk = C.practiceKeys(l),
              pd = pk.filter(store.isDone).length;
            const isNext = l === sec.lessons.find((x) => !C.lessonMastered(x));
            return row(
              `#/lesson/${sec.id}/${l.id}`,
              l.title,
              `${l.minutes || 20} min` + (pk.length ? ` · practice ${pd}/${pk.length}` : ''),
              C.lessonMastered(l)
                ? badge('Mastered', 'ok', 'check')
                : r
                  ? badge(`Best ${pct(r.best)}`)
                  : isNext
                    ? badge('Next', 'up', 'arrowRight')
                    : null,
            );
          }),
        ),
      ),
    );
  if (sec.labs?.length)
    kids.push(
      h(
        'section',
        {},
        h('h2', {}, sec.labsTitle || 'Laboratories'),
        h(
          'div',
          { class: 'items' },
          sec.labs.map((l) => {
            const r = store.s.labs[l.id];
            return row(
              `#/lab/${sec.id}/${l.id}`,
              l.title,
              l.kind || `${l.minutes || 60} min`,
              r?.done
                ? r.mode === 'hardware'
                  ? badge('Verified on hardware', 'ok', 'check')
                  : badge('Done without hardware', 'ok', 'check')
                : null,
            );
          }),
        ),
      ),
    );
  if (sec.lessons?.length)
    kids.push(
      h(
        'section',
        { class: 'panel' },
        h('h2', {}, 'Checkpoint test'),
        h(
          'p',
          {},
          `A test with at least one question from every lesson in this section. Passing at ${PASS * 100}% counts as demonstrating the section and unlocks what depends on it — the route for learners who already know the material.`,
        ),
        h(
          'div',
          { class: 'row' },
          h('a', { class: 'btn ghost', href: '#/checkpoint/' + sec.id }, 'Take the checkpoint'),
          store.s.checkpoints[sec.id] != null
            ? h('span', { class: 'muted' }, 'Best: ' + pct(store.s.checkpoints[sec.id]))
            : null,
        ),
      ),
    );
  const nextL = (sec.lessons || []).find((x) => !C.lessonMastered(x)),
    nextLab = !nextL && (sec.labs || []).find((x) => !C.labDone(x));
  const started = (sec.lessons || []).some((x) => store.s.lessons[x.id]);
  const cta = locked
    ? null
    : nextL
      ? h(
          'a',
          { class: 'btn', href: `#/lesson/${sec.id}/${nextL.id}` },
          (started ? 'Continue: ' : 'Start: ') + nextL.title,
          icon('arrowRight'),
        )
      : nextLab
        ? h(
            'a',
            { class: 'btn', href: `#/lab/${sec.id}/${nextLab.id}` },
            'Next lab: ' + nextLab.title,
            icon('arrowRight'),
          )
        : badge('Section complete', 'ok', 'check');
  const head = kids.shift();
  page(
    sec.title,
    sec.tagline,
    head,
    h(
      'div',
      { class: 'sechead' },
      h(
        'div',
        { class: 'secprog' },
        meter(p.pct, 'Section progress'),
        h(
          'span',
          {},
          `${pct(p.pct)} · ${p.mastered}/${p.lessons} lessons` + (p.labs ? ` · ${p.labsDone}/${p.labs} labs` : ''),
        ),
      ),
      cta ? h('div', { class: 'sechead-actions' }, cta) : null,
    ),
    ...kids,
  );
}

function toolbar(ref: string, title: string): HTMLDivElement {
  const bm = h('button', { type: 'button', class: 'btn small ghost' });
  const set = () => {
    const on = store.isBookmarked(ref);
    clear(bm).append(icon('bookmark'), on ? 'Bookmarked' : 'Bookmark');
    bm.setAttribute('aria-pressed', String(on));
  };
  bm.onclick = () => {
    const on = store.toggleBookmark(ref, title);
    set();
    toast(on ? 'Bookmarked. Find it under Bookmarks.' : 'Bookmark removed.', on ? 'ok' : 'info', 3200, 'bookmark');
  };
  set();
  return h(
    'div',
    { class: 'toolbar' },
    bm,
    h(
      'button',
      {
        type: 'button',
        class: 'btn small ghost',
        onclick: () => {
          store.addNote({ title: 'Notes: ' + title, ref });
          toast('Notebook entry created.');
          go('#/notebook');
        },
      },
      icon('notebook'),
      'Add notebook entry',
    ),
  );
}

function lessonView(sid: string, lid: string, focusKey?: string): void {
  const sec = C.section(sid),
    l = C.lessonOf(sid, lid);
  if (!sec || !l) return notFound();
  if (C.isLocked(sec)) return sectionView(sid);
  const idx = sec.lessons.indexOf(l),
    prev = sec.lessons[idx - 1],
    nxt = sec.lessons[idx + 1];
  const state = h('div', { class: 'mastery' });
  const drawState = () => {
    const r = store.s.lessons[l.id];
    const keys = C.practiceKeys(l),
      doneN = keys.filter(store.isDone).length;
    append(clear(state), [
      C.lessonMastered(l)
        ? badge(`Mastered · ${pct(r.best)}`, 'ok', 'check')
        : r
          ? badge(`Best ${pct(r.best)} · ${PASS * 100}% needed`)
          : badge('Quiz not taken yet'),
      keys.length
        ? badge(
            `Practice ${doneN} of ${keys.length}`,
            doneN === keys.length ? 'ok' : '',
            doneN === keys.length ? 'check' : null,
          )
        : null,
    ]);
  };
  const refresh = () => {
    drawState();
    renderNav();
  };
  const unsub = store.subscribe(() => (document.body.contains(state) ? drawState() : unsub()));
  const article = h('article', { class: 'lesson' }, renderBlocks(l.blocks, l.id));
  const bar = h('div', { class: 'readbar', 'aria-hidden': 'true' }, h('span'));
  const quizEl = l.quiz?.length
    ? quiz(l.quiz, {
        best: store.s.lessons[l.id]?.best,
        onAnswer: (q, first) => store.recordKind(q.kind, first),
        onFinish: (sc) => {
          store.recordQuiz(l.id, sc);
          if (C.lessonMastered(l)) C.enrollLesson(sec, l);
          refresh();
        },
      })
    : null;
  store.setLast(`#/lesson/${sid}/${lid}`, l.title);
  const items = outlineItems(article, quizEl);
  page(
    l.title,
    l.summary,
    crumbs(['Dashboard', '#/'], [sec.title, '#/section/' + sid], [`Lesson ${idx + 1} of ${sec.lessons.length}`]),
    h('div', { class: 'lessonmeta' }, state, toolbar(`#/lesson/${sid}/${lid}`, l.title)),
    bar,
    h(
      'div',
      { class: 'lesson-layout' + (items.length >= 4 ? ' has-rail' : '') },
      h(
        'div',
        { class: 'lesson-col' },
        outline(items),
        article,
        quizEl,
        pager(
          prev && { href: `#/lesson/${sid}/${prev.id}`, title: prev.title },
          nxt
            ? { href: `#/lesson/${sid}/${nxt.id}`, title: nxt.title, label: 'Next lesson' }
            : { href: '#/section/' + sid, title: sec.title, label: 'Back to section' },
        ),
      ),
      items.length >= 4 ? rail(items) : null,
    ),
  );
  main.classList.add('wide');
  refresh();
  // reading progress: how far through the lesson body the learner has scrolled
  const onScroll = () => {
    if (!bar.isConnected) return window.removeEventListener('scroll', onScroll);
    const r = article.getBoundingClientRect(),
      total = r.height - window.innerHeight * 0.5;
    (bar.firstChild as HTMLElement).style.width = Math.max(0, Math.min(1, total > 0 ? -r.top / total : 1)) * 100 + '%';
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  if (focusKey) {
    const el = article.querySelector(`[data-key="${CSS.escape(decodeURIComponent(focusKey))}"]`);
    if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 50);
  }
}

/** Headings plus the things to do in a lesson, so a long lesson can be navigated and resumed. */
interface OutlineItem {
  el: HTMLElement;
  text: string | null;
  /** A thing to do (exercise, prediction, tool) and not a heading. */
  sub: boolean;
  quiz?: boolean;
}
function outlineItems(article: HTMLElement, quizEl: HTMLElement | null): OutlineItem[] {
  const items: OutlineItem[] = [];
  // the article holds only what renderBlocks() built, which are HTML elements
  for (const el of article.children as HTMLCollectionOf<HTMLElement>) {
    if (el.matches('.prose'))
      el.querySelectorAll('h2').forEach((hd) => items.push({ el: hd, text: hd.textContent, sub: false }));
    else if (el.matches('.exercise')) items.push({ el, text: 'Exercise', sub: true });
    else if (el.matches('.predict')) items.push({ el, text: 'Predict first', sub: true });
    else if (el.matches('.widget'))
      items.push({ el, text: 'Hands-on: ' + (el.querySelector('.widget-title')?.textContent || 'tool'), sub: true });
  }
  if (quizEl) items.push({ el: quizEl, text: 'Check your understanding', sub: false, quiz: true });
  return items;
}
const jumpTo = (el: HTMLElement): void => {
  const y = el.getBoundingClientRect().top + window.scrollY - 72;
  window.scrollTo({ top: y });
  el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
};
/** Collapsible outline shown above the lesson on narrow screens. */
function outline(items: OutlineItem[]): HTMLDetailsElement | null {
  if (items.length < 4) return null;
  return h(
    'details',
    { class: 'outline' },
    h('summary', {}, `In this lesson · ${items.filter((i) => i.sub).length} things to do`),
    h(
      'ol',
      {},
      items.map((it) =>
        h('li', { class: it.sub ? 'sub' : '' }, h('button', { type: 'button', onclick: () => jumpTo(it.el) }, it.text)),
      ),
    ),
  );
}
/** Sticky outline beside the lesson on wide screens, highlighting the part currently on screen. */
function rail(items: OutlineItem[]): HTMLElement {
  const btns = items.map((it) => h('button', { type: 'button', onclick: () => jumpTo(it.el) }, it.text));
  const nav = h(
    'nav',
    { class: 'lesson-rail', 'aria-label': 'In this lesson' },
    h('h2', {}, 'In this lesson'),
    h(
      'ol',
      {},
      items.map((it, i) => h('li', { class: (it.sub ? 'sub' : '') + (it.quiz ? ' rail-q' : '') }, btns[i])),
    ),
  );
  const mark = () => {
    if (!nav.isConnected) return window.removeEventListener('scroll', mark);
    let cur = 0;
    const line = 140;
    items.forEach((it, i) => {
      if (it.el.getBoundingClientRect().top < line) cur = i;
    });
    btns.forEach((b, i) => {
      b.classList.toggle('cur', i === cur);
      if (i === cur) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  };
  window.addEventListener('scroll', mark, { passive: true });
  setTimeout(mark, 0);
  return nav;
}
interface PagerLink {
  href: string;
  title: string;
  label?: string;
}
function pager(prev: PagerLink | undefined, next: PagerLink | undefined): HTMLElement {
  return h(
    'nav',
    { class: 'pager', 'aria-label': 'Lesson navigation' },
    prev
      ? h('a', { href: prev.href, rel: 'prev' }, h('small', {}, 'Previous lesson'), h('span', {}, prev.title))
      : null,
    next
      ? h('a', { class: 'nx', href: next.href, rel: 'next' }, h('small', {}, next.label), h('span', {}, next.title))
      : null,
  );
}

function labView(sid: string, lid: string): void {
  const sec = C.section(sid),
    lab = C.labOf(sid, lid);
  if (!sec || !lab) return notFound();
  if (C.isLocked(sec)) return sectionView(sid);
  const miss = (lab.requires || []).map(C.section).filter((r): r is Section => !!r && !C.sectionPassed(r));
  const head = [crumbs(['Dashboard', '#/'], [sec.title, '#/section/' + sid], [lab.kind || 'Laboratory'])];
  store.setLast(`#/lab/${sid}/${lid}`, lab.title);
  if (miss.length && !store.s.settings.review) {
    // Lab-level prerequisites lock the lab itself; the learner still sees what it will ask of them.
    return page(
      lab.title,
      lab.summary,
      ...head,
      h(
        'aside',
        { class: 'callout c-warn' },
        h('div', { class: 'tag' }, 'Locked'),
        h('p', {}, 'This project builds on sections you have not demonstrated yet:'),
        h(
          'ul',
          {},
          miss.map((r) =>
            h(
              'li',
              {},
              h('a', { href: '#/section/' + r.id }, r.title),
              ' — master its lessons or ',
              h('a', { href: '#/checkpoint/' + r.id }, 'pass its checkpoint test'),
              '.',
            ),
          ),
        ),
      ),
      h(
        'section',
        {},
        h('h2', {}, 'What you will do'),
        h(
          'ul',
          {},
          (lab.objectives || []).map((o) => h('li', { html: inline(o) })),
        ),
      ),
    );
  }
  page(
    lab.title,
    lab.summary,
    ...head,
    h(
      'div',
      { class: 'lessonmeta' },
      h('span', { class: 'muted' }, `About ${lab.minutes || 60} minutes`),
      toolbar(`#/lab/${sid}/${lid}`, lab.title),
    ),
    renderLab(lab, renderNav),
  );
}

function checkpointView(sid: string): void {
  const sec = C.section(sid);
  if (!sec) return notFound();
  const n = C.checkpointQuestions(sec).length;
  page(
    'Checkpoint: ' + sec.title,
    `${n} questions, with at least one from every lesson in the section. ${PASS * 100}% on first attempts demonstrates it.`,
    crumbs(['Dashboard', '#/'], [sec.title, '#/section/' + sid], ['Checkpoint']),
    n
      ? quiz(() => C.checkpointQuestions(sec), {
          title: 'Checkpoint test',
          best: store.s.checkpoints[sid],
          onAnswer: (q, first) => store.recordKind(q.kind, first),
          onFinish: (sc) => {
            store.recordCheckpoint(sid, sc);
            renderNav();
          },
        })
      : h('p', {}, 'No questions available yet.'),
  );
}

// ---- Spaced review -----------------------------------------------------------
function reviewView(mode?: string): void {
  const deck = C.reviewDeck(),
    now = Date.now();
  const due = deck.filter((c) => c.due <= now).sort((a, b) => a.due - b.due);
  const early = mode === 'early';
  const cards = (early ? [...deck].sort((a, b) => a.box - b.box || a.due - b.due) : due).slice(0, 12);
  const kids = [
    h('div', {
      class: 'prose',
      html: md(
        `Questions from lessons you have mastered come back here at growing intervals: after ${INTERVALS.slice(1).join(', ')} days. Answer from memory. A miss sends the question back to tomorrow and points you at the lesson. This is what keeps week-two material available in week ten.`,
      ),
    }),
  ];
  if (!deck.length)
    kids.push(
      emptyState({
        icon: 'review',
        title: 'Nothing to review yet',
        text: 'When you master a lesson, its questions join your review deck and come back over the following weeks.',
        actions: [h('a', { class: 'btn', href: '#/' }, 'Continue the course')],
      }),
    );
  else if (!cards.length) {
    const next = Math.min(...deck.map((c) => c.due));
    kids.push(
      emptyState({
        icon: 'check',
        title: 'Nothing is due',
        text: `${deck.length} questions are in your deck. The next one is due ${new Date(next).toLocaleDateString()}.`,
        actions: [h('a', { class: 'btn ghost', href: '#/review/early' }, 'Review early anyway')],
      }),
    );
  } else {
    let left = cards.length,
      right = 0;
    const summary = h(
      'div',
      { class: 'quiz-status', 'aria-live': 'polite' },
      `${cards.length} of ${early ? deck.length : due.length} ${early ? 'in the deck' : 'due'} in this session.`,
    );
    kids.push(
      ...cards.map((c, i) => {
        const from = h('div', { class: 'from' });
        const q = question(c.q, i, (first) => {
          store.reviewAnswer(c.qid, first);
          store.recordKind(c.q.kind, first);
          left--;
          if (first) right++;
          append(clear(from), [
            first
              ? `Remembered. Returns in ${INTERVALS[store.s.review[c.qid].box]} days.`
              : 'Missed, so it returns tomorrow. Revisit ',
            first ? null : h('a', { href: `#/lesson/${c.sec.id}/${c.lesson.id}` }, c.lesson.title),
            first ? null : '.',
          ]);
          if (!left) {
            summary.className = 'quiz-status pass';
            append(clear(summary), [
              `Session done: ${right} of ${cards.length} from memory. `,
              h('a', { href: '#/review' }, 'Check for more'),
              ' · ',
              h('a', { href: '#/' }, 'Dashboard'),
            ]);
            renderNav();
          }
        });
        return h(
          'div',
          { class: 'review-card' },
          q,
          from,
          h('div', { class: 'from' }, `${c.sec.title} · ${c.lesson.title}`),
        );
      }),
      summary,
    );
  }
  page('Review', `${due.length} due now · ${deck.length} in your deck`, ...kids);
}

// ---- Practice index ------------------------------------------------------------
function practiceView(filter?: string): void {
  const only = filter === 'c' ? 'C exercise' : null;
  let total = 0,
    done = 0;
  const secs = C.sections.map((sec) => {
    const locked = C.isLocked(sec);
    const rows: HTMLElement[] = [];
    for (const l of sec.lessons || [])
      for (const it of C.practiceItems(l)) {
        const kind = practiceLabel(it.b);
        if (only && kind !== only) continue;
        const d = store.isDone(it.key);
        total++;
        if (d) done++;
        const name =
          it.b.t === 'exercise'
            ? (it.b.prompt || '')
                .replace(/[`*#\[\]]/g, '')
                .split(/(?<=[.?!])\s/)[0]
                .slice(0, 90)
            : (it.b.props?.title || it.b.title || WIDGETS[it.b.name]?.title || it.b.name) +
              (it.b.name !== 'c-lab'
                ? ': ' +
                  (it.b.props?.challenge ||
                    it.b.props?.scenario ||
                    it.b.props?.device ||
                    it.b.props?.capture ||
                    it.b.props?.image ||
                    '')
                : '');
        rows.push(
          locked
            ? h(
                'div',
                { class: 'pitem' },
                h('span', { class: 'mk' }, '○'),
                h('span', { class: 'muted' }, name),
                h('span', { class: 'kind' }, 'locked'),
              )
            : h(
                'a',
                {
                  class: 'pitem' + (d ? ' done' : ''),
                  href: `#/lesson/${sec.id}/${l.id}/${encodeURIComponent(it.key)}`,
                },
                h('span', { class: 'mk' }, d ? '●' : '○'),
                h('span', {}, name, h('span', { class: 'muted' }, ' — ' + l.title)),
                h('span', { class: 'kind' }, kind),
              ),
        );
      }
    return rows.length ? h('section', {}, h('h2', {}, sec.title), h('div', { class: 'items' }, rows)) : null;
  });
  page(
    'Practice',
    `${done} of ${total} done. Every exercise and tool challenge in the course, so you can drill one skill without rereading a lesson.`,
    h(
      'nav',
      { class: 'w-tabs', 'aria-label': 'Filter practice items' },
      h(
        'a',
        { class: 'w-tab' + (!only ? ' on' : ''), href: '#/practice', 'aria-current': !only ? 'page' : null },
        'Everything',
      ),
      h(
        'a',
        { class: 'w-tab' + (only ? ' on' : ''), href: '#/practice/c', 'aria-current': only ? 'page' : null },
        'C programming only',
      ),
    ),
    ...secs,
  );
}

// ---- Tool pages -----------------------------------------------------------
function skillsView(): void {
  const skills = C.allSkills();
  const body = Object.entries(C.TRACKS).map(([tk, tname]) => {
    const rows = skills.filter((x) => x.track === tk);
    if (!rows.length) return null;
    const lv = rows.map(C.skillLevel),
      at = (n: number) => lv.filter((x) => x >= n).length;
    return h(
      'section',
      {},
      h('h2', {}, tname),
      h(
        'div',
        { class: 'matrix-sum' },
        badge(`${rows.length} skills`),
        badge(`${at(1)} explained`, at(1) ? 'ok' : ''),
        badge(`${at(3)} built in a lab`, at(3) ? 'ok' : ''),
        badge(`${at(4)} verified on hardware`, at(4) ? 'ok' : ''),
      ),
      h(
        'div',
        { class: 'table-wrap' },
        h(
          'table',
          { class: 'matrix' },
          h('caption', { class: 'sr-only' }, `${tname} skills and the evidence level reached`),
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              h('th', {}, 'Skill you can demonstrate'),
              h('th', {}, 'Section'),
              C.LEVELS.slice(1).map((n) => h('th', { class: 'lv' }, n)),
            ),
          ),
          h(
            'tbody',
            {},
            rows.map((sk) => {
              const lv = C.skillLevel(sk);
              return h(
                'tr',
                {},
                h('td', {}, sk.name),
                h('td', {}, h('a', { href: '#/section/' + sk.section }, sk.sectionTitle)),
                [1, 2, 3, 4].map((n) =>
                  h(
                    'td',
                    { class: 'lv ' + (lv >= n ? 'on' : '') },
                    h('span', { 'aria-hidden': 'true' }, lv >= n ? '●' : '○'),
                    h('span', { class: 'sr-only' }, lv >= n ? 'reached' : 'not yet'),
                  ),
                ),
              );
            }),
          ),
        ),
      ),
    );
  });
  page(
    'Skills matrix',
    'What you have shown you can do, and with what evidence.',
    h('div', {
      class: 'prose',
      html: md(`
- **Explained** — you passed the assessment of a lesson that teaches the skill.
- **Practised** — you mastered every lesson for the skill and completed their exercises and simulator challenges.
- **Built in a lab** — you completed a laboratory that uses the skill, in simulation or by review.
- **Verified on hardware** — you recorded that lab as built and tested on a physical board. Only you can attest to this.`),
    }),
    ...body,
  );
}

function notebookView(): void {
  const listEl = h('div', { class: 'notes' });
  const add = () => {
    store.addNote({ title: '' });
    draw();
    listEl.querySelector('input')?.focus();
  };
  const draw = () => {
    clear(listEl);
    if (!store.s.notes.length) {
      listEl.append(
        emptyState({
          icon: 'notebook',
          title: 'Your notebook is empty',
          text: 'Add an entry for each lab: wiring as built, what you measured, what failed and how you found it. Lessons and labs have an “Add notebook entry” button that links the entry to the page.',
          actions: [h('button', { type: 'button', class: 'btn', onclick: add }, icon('plus'), 'New entry')],
        }),
      );
      return;
    }
    for (const n of store.s.notes) {
      const saved = h(
        'span',
        { class: 'saved', 'aria-live': 'polite' },
        'Last edited ' + new Date(n.ts).toLocaleString(),
      );
      const mark = () => {
        saved.textContent = 'Saved';
      };
      const title = h('input', {
        type: 'text',
        value: n.title,
        placeholder: 'Untitled entry',
        'aria-label': 'Entry title',
        oninput: () => {
          store.updateNote(n.id, { title: title.value });
          mark();
        },
      });
      const body = h(
        'textarea',
        {
          rows: 6,
          placeholder: 'Date, setup, measurements, observations, conclusions…',
          'aria-label': 'Entry text',
          oninput: () => {
            store.updateNote(n.id, { body: body.value });
            mark();
          },
        },
        n.body,
      );
      body.value = n.body;
      listEl.append(
        h(
          'article',
          { class: 'note' },
          title,
          body,
          h(
            'div',
            { class: 'row' },
            h('span', { class: 'row' }, saved, n.ref ? h('a', { href: n.ref }, 'Open the linked page') : null),
            h(
              'button',
              {
                type: 'button',
                class: 'btn small danger',
                onclick: async () => {
                  if (
                    await confirmDialog({
                      title: 'Delete this entry?',
                      body: `“${n.title || 'Untitled entry'}” will be removed from this browser. This cannot be undone.`,
                      confirm: 'Delete entry',
                      danger: true,
                    })
                  ) {
                    store.deleteNote(n.id);
                    draw();
                    toast('Entry deleted.', 'info');
                  }
                },
              },
              icon('trash'),
              'Delete',
            ),
          ),
        ),
      );
    }
  };
  draw();
  page(
    'Lab notebook',
    'Your own record, saved as you type in this browser. Export it from Settings or download it here to keep a copy.',
    h(
      'div',
      { class: 'row' },
      h('button', { type: 'button', class: 'btn', onclick: add }, icon('plus'), 'New entry'),
      h(
        'button',
        {
          type: 'button',
          class: 'btn ghost',
          onclick: () => {
            if (!store.s.notes.length) return toast('There are no entries to download yet.', 'info');
            const t = store.s.notes
              .map((n) => `# ${n.title}\n${new Date(n.ts).toISOString()}\n\n${n.body}\n`)
              .join('\n---\n\n');
            const a = h('a', {
              href: URL.createObjectURL(new Blob([t], { type: 'text/markdown' })),
              download: 'lab-notebook.md',
            });
            a.click();
            toast('Downloaded lab-notebook.md');
          },
        },
        icon('download'),
        'Download as Markdown',
      ),
    ),
    listEl,
  );
}

function bookmarksView(): void {
  const list = h('div');
  const draw = () => {
    clear(list).append(
      store.s.bookmarks.length
        ? h(
            'div',
            { class: 'items' },
            store.s.bookmarks.map((b) =>
              h(
                'div',
                { class: 'item' },
                h('a', { class: 'ititle', href: b.ref }, b.title),
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'btn small quiet',
                    'aria-label': 'Remove bookmark: ' + b.title,
                    onclick: () => {
                      store.toggleBookmark(b.ref, b.title);
                      draw();
                      toast('Bookmark removed.', 'info');
                    },
                  },
                  'Remove',
                ),
              ),
            ),
          )
        : emptyState({
            icon: 'bookmark',
            title: 'No bookmarks yet',
            text: 'Use the Bookmark button at the top of any lesson or lab, or next to a glossary term, to keep it here.',
          }),
    );
  };
  draw();
  page('Bookmarks', 'Pages and terms you marked to come back to.', list);
}

function filterable<T>(
  placeholder: string,
  items: T[],
  render: (it: T) => Child,
  text: (it: T) => string,
  initial = '',
): [HTMLInputElement, HTMLParagraphElement, HTMLDivElement] {
  const out = h('div', { class: 'flist' });
  const count = h('p', { class: 'count', role: 'status', 'aria-live': 'polite' });
  const input = h('input', {
    type: 'search',
    class: 'filter',
    placeholder,
    value: initial,
    'aria-label': placeholder.replace(/…$/, ''),
  });
  let t: ReturnType<typeof setTimeout> | undefined;
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    clear(out);
    const hit = items.filter((it) => !q || text(it).toLowerCase().includes(q));
    count.textContent = q
      ? `${hit.length} of ${items.length} match “${input.value.trim()}”`
      : `${items.length} entries`;
    const shown = hit.slice(0, 200);
    append(out, [
      hit.length
        ? shown.map(render)
        : emptyState({
            icon: 'search',
            title: 'No matches',
            text: `Nothing matches “${input.value.trim()}”. Try a shorter word, or search the whole course.`,
            actions: [
              h(
                'a',
                { class: 'btn ghost', href: '#/search/' + encodeURIComponent(input.value.trim()) },
                'Search the whole course',
              ),
            ],
          }),
      hit.length > shown.length
        ? h('p', { class: 'muted' }, `Showing the first ${shown.length}. Type more to narrow the list.`)
        : null,
    ]);
  };
  input.oninput = () => {
    clearTimeout(t);
    t = setTimeout(draw, 80);
  };
  draw();
  return [input, count, out];
}

function glossaryView(term?: string): void {
  const g = C.glossary();
  const q = term ? decodeURIComponent(term) : '';
  page(
    'Glossary',
    'Every term used in the course, with the sections that teach it.',
    ...filterable(
      'Filter terms…',
      g,
      (it) => {
        const ref = '#/glossary/' + encodeURIComponent(it.term.toLowerCase());
        const bm: HTMLButtonElement = h(
          'button',
          {
            type: 'button',
            class: 'btn small quiet',
            'aria-pressed': String(store.isBookmarked(ref)),
            'aria-label': 'Bookmark ' + it.term,
            onclick: () => {
              const on = store.toggleBookmark(ref, 'Glossary: ' + it.term);
              bm.setAttribute('aria-pressed', String(on));
              bm.lastChild!.textContent = on ? 'Bookmarked' : 'Bookmark';
              toast(on ? `Bookmarked “${it.term}”.` : 'Bookmark removed.', on ? 'ok' : 'info');
            },
          },
          icon('bookmark'),
          h('span', {}, store.isBookmarked(ref) ? 'Bookmarked' : 'Bookmark'),
        );
        return h(
          'dl',
          { class: 'gterm' },
          h('dt', {}, it.term, ' ', bm),
          h('dd', { html: md(it.def) }),
          h(
            'dd',
            { class: 'muted text-xs' },
            'Taught in ',
            it.sections.map((x, i) => [i ? ', ' : '', h('a', { href: '#/section/' + x.id }, x.title)]),
          ),
        );
      },
      (it) => it.term + ' ' + it.def,
      q,
    ),
  );
}

/** Clicking a glossary link inside a lesson shows the definition in place instead of leaving the lesson. */
function glossPopover(a: Element): void {
  document.querySelector('.gloss-pop')?.remove();
  const term = decodeURIComponent((a.getAttribute('href') ?? '').split('/').pop() ?? '');
  const g = C.glossaryLookup(term);
  const pop = h(
    'div',
    { class: 'gloss-pop', role: 'dialog', 'aria-label': 'Definition' },
    g
      ? [
          h('h4', {}, g.term),
          h('div', { html: md(g.def) }),
          h(
            'div',
            { class: 'meta' },
            h('a', { href: '#/glossary/' + encodeURIComponent(g.term.toLowerCase()) }, 'Open in glossary'),
          ),
        ]
      : [
          h('p', {}, `“${term}” is not in the glossary yet.`),
          h(
            'div',
            { class: 'meta' },
            h('a', { href: '#/search/' + encodeURIComponent(term) }, 'Search the course for it'),
          ),
        ],
  );
  document.body.append(pop);
  const r = a.getBoundingClientRect();
  pop.style.top = r.bottom + window.scrollY + 6 + 'px';
  pop.style.left =
    Math.max(
      8,
      Math.min(r.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - pop.offsetWidth - 8),
    ) + 'px';
}
document.addEventListener('click', (e) => {
  const target = e.target as Element | null;
  const a = target?.closest?.('a.gloss');
  if (a && main.contains(a) && !a.closest('.gloss-pop')) {
    e.preventDefault();
    glossPopover(a);
    return;
  }
  if (!target?.closest?.('.gloss-pop')) document.querySelector('.gloss-pop')?.remove();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelector('.gloss-pop')?.remove();
    closeNav();
  }
  if (
    e.key === '/' &&
    !e.ctrlKey &&
    !e.metaKey &&
    !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') &&
    !(document.activeElement as HTMLElement | null)?.isContentEditable
  ) {
    e.preventDefault();
    openSearch();
  }
});

function troubleView(): void {
  page(
    'Troubleshooting',
    'Symptoms first. Find what you are seeing, then check causes in order of likelihood.',
    ...filterable(
      'Describe the symptom…',
      C.troubleshooting(),
      (t) =>
        h(
          'article',
          { class: 'trouble' },
          h('h2', {}, t.symptom),
          h('div', { class: 'meta' }, t.area || t.sectionTitle),
          h('div', { html: md('**Likely causes.** ' + t.causes) }),
          h('div', { html: md('**What to do.** ' + t.fix) }),
        ),
      (t) => [t.symptom, t.area, t.causes, t.fix].join(' '),
    ),
  );
}

// ---- Embedded Defense map ---------------------------------------------------
/** The keys TIERS lists in content/defense/map.ts, each of which is a list of unit ids on every domain. */
type Tier = 'base' | 'apply' | 'defend';
function defenseMapView(): void {
  const done = (u: C.UnitHit): boolean => (u.isLab ? C.labDone(u.unit) : C.lessonMastered(u.unit));
  const item = (id: string) => {
    const u = C.findUnit(id);
    if (!u) return null;
    const ok = done(u);
    return h(
      'li',
      { class: ok ? 'done' : '' },
      ok
        ? [icon('check'), h('span', { class: 'sr-only' }, 'Demonstrated: ')]
        : h('span', { class: 'dot', 'aria-hidden': 'true' }),
      h('a', { href: u.href }, u.unit.title),
      h('span', { class: 'muted' }, ` ${u.sec.title}${u.isLab ? ' · ' + (u.unit.kind || 'Lab').toLowerCase() : ''}`),
    );
  };
  page(
    'Embedded Defense map',
    'The focus of this course, its seven domains, and the lessons that teach each one.',
    crumbs(['Dashboard', '#/'], ['Embedded Defense map']),
    h(
      'section',
      { class: 'panel' },
      h('div', { html: md(DEFINITION) }),
      h(
        'p',
        { class: 'muted' },
        'Each domain is shown in three tiers. Fundamentals are ordinary engineering knowledge and are not dressed up as security. The second tier is where a fundamental becomes a security question. The third holds techniques that exist only because of attackers.',
      ),
    ),
    DOMAINS.map((d, i) => {
      const units = [...new Set([...d.apply, ...d.defend])].map(C.findUnit).filter((u) => u !== null),
        n = units.filter(done).length;
      return h(
        'section',
        { class: 'dmap', id: 'domain-' + d.id },
        h('h2', {}, `${i + 1}. ${d.title}`),
        h('p', {}, d.summary),
        h(
          'div',
          { class: 'dmap-meter' },
          meter(units.length ? n / units.length : 0, d.title + ' security lessons demonstrated'),
          h('span', { class: 'num' }, `${n} / ${units.length}`),
          h('span', { class: 'muted' }, 'security lessons and labs demonstrated'),
        ),
        h(
          'details',
          {},
          h('summary', {}, 'What this domain covers'),
          h(
            'ul',
            {},
            d.covers.map((c) => h('li', {}, c)),
          ),
        ),
        h(
          'div',
          { class: 'dmap-tiers' },
          TIERS.map(([k, label]) =>
            h(
              'div',
              { class: 'dmap-tier t-' + k },
              h('h3', {}, label),
              h('ul', { class: 'plain' }, d[k as Tier].map(item)),
            ),
          ),
        ),
      );
    }),
  );
}

function referencesView(): void {
  const refs = C.references(),
    by: Record<string, C.ReferenceItem[]> = {};
  for (const r of refs) (by[r.org || 'Other'] ||= []).push(r);
  page(
    'Primary sources',
    'The manufacturer, standards-body and competition documents this curriculum is written against. When this app and a datasheet disagree, the datasheet wins.',
    Object.entries(by)
      .sort()
      .map(([org, rs]) =>
        h(
          'section',
          {},
          h('h2', {}, org),
          h(
            'ul',
            {},
            rs.map((r) =>
              h(
                'li',
                {},
                h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.title),
                r.note ? ' — ' + r.note : '',
              ),
            ),
          ),
        ),
      ),
  );
}

function workbenchView(name?: string): void {
  if (name && isWidgetName(name)) {
    const w = WIDGETS[name],
      body = h('div', { class: 'widget-body' });
    page(
      w.title,
      w.desc + ' A simulation: verify anything that matters on a real board.',
      crumbs(['Workbench', '#/workbench'], [w.title]),
      h(
        'figure',
        { class: 'widget' },
        h(
          'div',
          { class: 'widget-bar' },
          h('span', { class: 'widget-title' }, w.group),
          h(
            'span',
            { class: 'sim-badge', title: 'A simulation running in your browser, not a measurement of real hardware.' },
            'Simulation',
          ),
        ),
        body,
      ),
    );
    mountWidget(body, name, {}, {});
    return;
  }
  const groups: Record<string, [string, WidgetMeta][]> = {};
  for (const [k, w] of Object.entries(WIDGETS)) (groups[w.group] ||= []).push([k, w]);
  page(
    'Workbench',
    `All ${Object.keys(WIDGETS).length} simulators and calculators from the course, usable on their own. Lessons use the same tools with a specific task set.`,
    Object.entries(groups).map(([g, ws]) =>
      h(
        'section',
        {},
        h('h2', {}, g),
        h(
          'div',
          { class: 'toolgrid' },
          ws.map(([k, w]) =>
            h('a', { class: 'toolcard', href: '#/workbench/' + k }, h('strong', {}, w.title), h('span', {}, w.desc)),
          ),
        ),
      ),
    ),
  );
}

function settingsView(): void {
  const seg = h(
    'div',
    { class: 'seg', role: 'group', 'aria-label': 'Theme' },
    (['auto', 'light', 'dark'] satisfies Theme[]).map((t) => {
      const b = h(
        'button',
        {
          type: 'button',
          'aria-pressed': String(store.s.settings.theme === t),
          onclick: () => {
            store.set('theme', t);
            applyTheme();
            seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          },
        },
        t === 'auto' ? 'Auto' : t[0].toUpperCase() + t.slice(1),
      );
      return b;
    }),
  );
  const sizes: Record<TextSize, string> = { s: 'Small', m: 'Standard', l: 'Large', xl: 'Larger' };
  const size = h(
    'div',
    { class: 'seg', role: 'group', 'aria-label': 'Text size' },
    (Object.entries(sizes) as [TextSize, string][]).map(([k, label]) => {
      const b = h(
        'button',
        {
          type: 'button',
          'aria-pressed': String((store.s.settings.textSize || 'm') === k),
          onclick: () => {
            store.set('textSize', k);
            applyTextSize();
            size.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          },
        },
        label,
      );
      return b;
    }),
  );
  const review: HTMLInputElement = h('input', {
    type: 'checkbox',
    id: 'set-review',
    checked: store.s.settings.review,
    onchange: () => {
      store.set('review', review.checked);
      renderNav();
      toast(
        review.checked ? 'Review mode on: every section is open.' : 'Review mode off: prerequisites apply again.',
        'info',
      );
    },
  });
  const file: HTMLInputElement = h('input', {
    type: 'file',
    accept: 'application/json',
    hidden: true,
    onchange: async () => {
      const f = file.files?.[0];
      file.value = '';
      if (!f) return;
      if (
        !(await confirmDialog({
          title: 'Replace your progress?',
          body: `Importing “${f.name}” replaces all progress, notes and bookmarks in this browser with the contents of the file.`,
          confirm: 'Import and replace',
        }))
      )
        return;
      try {
        store.importJSON(await f.text());
        route();
        toast('Progress imported.');
      } catch (e) {
        toast('That file is not a progress export from this course. Nothing was changed.', 'bad', 5000);
      }
    },
  });
  page(
    'Settings',
    'Appearance, access to sections, and the data this course keeps in your browser.',
    h(
      'section',
      { class: 'panel' },
      h('h2', {}, 'Appearance'),
      h(
        'div',
        { class: 'settings-row' },
        h(
          'div',
          {},
          h('strong', {}, 'Theme'),
          h('p', {}, 'Auto follows your system’s light or dark setting. The button at the top right switches it too.'),
        ),
        seg,
      ),
      h(
        'div',
        { class: 'settings-row' },
        h(
          'div',
          {},
          h('strong', {}, 'Text size'),
          h('p', {}, 'Scales all text in the course. Standard is slightly larger than your browser’s default size.'),
        ),
        size,
      ),
    ),
    h(
      'section',
      { class: 'panel' },
      h('h2', {}, 'Access'),
      h(
        'div',
        { class: 'settings-row' },
        h(
          'label',
          { class: 'check-row', for: 'set-review' },
          review,
          h(
            'div',
            {},
            h('strong', {}, 'Review mode'),
            h(
              'p',
              {},
              'Open every section regardless of prerequisites. For instructors and returning learners; it does not change what counts as demonstrated.',
            ),
          ),
        ),
      ),
    ),
    h(
      'section',
      { class: 'panel' },
      h('h2', {}, 'Your data'),
      h(
        'p',
        { class: 'desc' },
        'Progress, notes and bookmarks are stored only in this browser. Export them to move to another browser or keep a backup.',
      ),
      h(
        'div',
        { class: 'settings-row' },
        h('div', {}, h('strong', {}, 'Export and import'), h('p', {}, 'A single JSON file containing everything.')),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              type: 'button',
              class: 'btn',
              onclick: () => {
                const a = h('a', {
                  href: URL.createObjectURL(new Blob([store.exportJSON()], { type: 'application/json' })),
                  download: 'mitre-prep-tool-progress.json',
                });
                a.click();
                toast('Downloaded mitre-prep-tool-progress.json');
              },
            },
            icon('download'),
            'Export progress',
          ),
          h(
            'button',
            { type: 'button', class: 'btn ghost', onclick: () => file.click() },
            icon('upload'),
            'Import progress',
          ),
          file,
        ),
      ),
      h(
        'div',
        { class: 'settings-row' },
        h(
          'div',
          {},
          h('strong', {}, 'Erase everything'),
          h('p', {}, 'Removes all progress, notes and bookmarks from this browser.'),
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'btn danger',
            onclick: async () => {
              if (
                await confirmDialog({
                  title: 'Erase everything?',
                  body: 'All progress, notes and bookmarks in this browser will be deleted. Export first if you might want them back. This cannot be undone.',
                  confirm: 'Erase everything',
                  danger: true,
                })
              ) {
                store.reset();
                applyTheme();
                applyTextSize();
                route();
                toast('Everything was erased.', 'info');
              }
            },
          },
          icon('trash'),
          'Erase everything',
        ),
      ),
    ),
  );
}

// ---- Search ------------------------------------------------------------------
/** What a search result shows and matches. */
interface IndexEntry {
  kind: string;
  title: string;
  where: string;
  href: string;
  text: string;
}
/** An entry with its title and text in lower case, for matching. */
interface SearchDoc extends IndexEntry {
  lt: string;
  lx: string;
}
interface SearchHit {
  o: SearchDoc;
  score: number;
}
interface SearchResult {
  terms: string[];
  /** Number of matches before the limit was applied. Absent for an empty query. */
  total?: number;
  hits: SearchHit[];
}
/** A block seen only as the text a search can match. Each block type has some of these fields. */
interface BlockText {
  t: string;
  md?: string;
  q?: string;
  prompt?: string;
  reveal?: string;
  caption?: string;
  code?: string;
}
let INDEX: SearchDoc[] | undefined;
function buildIndex(): SearchDoc[] {
  const out: IndexEntry[] = [];
  const fields = (b: BlockText) => [b.md, b.q, b.prompt, b.reveal, b.caption, b.code];
  const textOf = (blocks: readonly Block[] | undefined) =>
    (blocks || []).map((b) => (typeof b === 'string' ? b : fields(b).filter(Boolean).join(' '))).join(' ');
  for (const sec of C.sections) {
    for (const l of sec.lessons || [])
      out.push({
        kind: 'Lesson',
        title: l.title,
        where: sec.title,
        href: `#/lesson/${sec.id}/${l.id}`,
        text: (l.summary || '') + ' ' + textOf(l.blocks),
      });
    for (const l of sec.labs || [])
      out.push({
        kind: l.kind || 'Lab',
        title: l.title,
        where: sec.title,
        href: `#/lab/${sec.id}/${l.id}`,
        text: [
          l.summary,
          ...(l.objectives || []),
          typeof l.background === 'string' ? l.background : textOf(l.background),
          ...(l.steps || []).map((s) => s.title + ' ' + (s.md || '')),
        ].join(' '),
      });
  }
  for (const g of C.glossary())
    out.push({
      kind: 'Glossary',
      title: g.term,
      where: '',
      href: '#/glossary/' + encodeURIComponent(g.term.toLowerCase()),
      text: g.def,
    });
  for (const t of C.troubleshooting())
    out.push({
      kind: 'Troubleshooting',
      title: t.symptom,
      where: t.sectionTitle,
      href: '#/troubleshooting',
      text: t.causes + ' ' + t.fix,
    });
  for (const [k, w] of Object.entries(WIDGETS))
    out.push({ kind: 'Tool', title: w.title, where: w.group, href: '#/workbench/' + k, text: '' });
  return out.map((o) => ({ ...o, lt: o.title.toLowerCase(), lx: o.text.toLowerCase() }));
}
/** Rank index entries for a query: every word must appear; title matches count most. */
function searchIndex(q: string, limit = 60): SearchResult {
  INDEX ||= buildIndex();
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return { terms, hits: [] };
  const hits = INDEX.map((o) => {
    let score = 0;
    for (const t of terms) {
      const a = o.lt.includes(t),
        b = o.lx.includes(t);
      if (!a && !b) return null;
      score += (a ? 10 : 0) + (b ? 1 : 0) + (o.lt.startsWith(t) ? 4 : 0);
    }
    return { o, score };
  })
    .filter((x) => x !== null)
    .sort((a, b) => b.score - a.score);
  return { terms, total: hits.length, hits: hits.slice(0, limit) };
}
function searchView(q?: string): void {
  q = decodeURIComponent(q || '').trim();
  const { terms, total = 0, hits } = searchIndex(q);
  const snip = (o: SearchDoc): string => {
    const i = o.lx.indexOf(terms[0]);
    return i < 0 ? '' : '…' + o.text.slice(Math.max(0, i - 60), i + 100).replace(/[`*#|\n]+/g, ' ') + '…';
  };
  const input = document.getElementById('q') as HTMLInputElement | null;
  if (input && input.value !== q) input.value = q;
  page(
    q ? `Results for “${q}”` : 'Search',
    q
      ? `${total} result${total === 1 ? '' : 's'} across lessons, labs, glossary, troubleshooting and tools${total > hits.length ? `; showing the best ${hits.length}` : ''}.`
      : null,
    hits.length
      ? h(
          'div',
          { class: 'items' },
          hits.map(({ o }) =>
            h(
              'a',
              { class: 'item tall', href: o.href },
              h('span', { class: 'ititle' }, o.title),
              h('span', { class: 'imeta' }, o.kind + (o.where ? ' · ' + o.where : '')),
              h('span', { class: 'snip' }, snip(o)),
            ),
          ),
        )
      : emptyState({
          icon: 'search',
          title: q ? 'No matches' : 'Search the course',
          text: q
            ? 'Every word you type must appear. Try fewer or shorter words, or a symptom such as “garbage characters”.'
            : 'Type in the search box at the top. Press / from anywhere to jump to it.',
        }),
  );
}

function notFound(): void {
  page(
    'Page not found',
    'That address does not match anything in the course. The link may be from an older version.',
    emptyState({
      icon: 'alert',
      title: 'Nothing here',
      text: 'Go back to the dashboard, or search for what you were looking for.',
      actions: [
        h('a', { class: 'btn', href: '#/' }, 'Go to the dashboard'),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => openSearch() }, icon('search'), 'Search'),
      ],
    }),
  );
}

function route(): void {
  const [, r, a, b, c] = location.hash.split('/');
  document.querySelector('.gloss-pop')?.remove();
  closeNav(false);
  closeSuggest();
  document.body.classList.remove('searchopen');
  if (r !== 'search' && document.activeElement !== qInput) qInput.value = '';
  const views: Record<string, (() => void) | undefined> = {
    '': dashboard,
    section: () => sectionView(a),
    lesson: () => lessonView(a, b, c),
    review: () => reviewView(a),
    practice: () => practiceView(a),
    lab: () => labView(a, b),
    checkpoint: () => checkpointView(a),
    skills: skillsView,
    notebook: notebookView,
    bookmarks: bookmarksView,
    glossary: () => glossaryView(a),
    troubleshooting: troubleView,
    references: referencesView,
    defense: defenseMapView,
    workbench: () => workbenchView(a),
    settings: settingsView,
    search: () => searchView(a),
  };
  (views[r || ''] || notFound)();
  renderNav();
}

// ---- Mobile navigation drawer --------------------------------------------------
const menuBtn = document.getElementById('menu') as HTMLElement;
function openNav(): void {
  document.body.classList.add('navopen');
  menuBtn.setAttribute('aria-expanded', 'true');
  menuBtn.setAttribute('aria-label', 'Close navigation');
  (nav.querySelector<HTMLElement>('.navlink.on') || nav.querySelector<HTMLElement>('.navlink'))?.focus();
}
function closeNav(returnFocus = true): void {
  if (!document.body.classList.contains('navopen')) return;
  document.body.classList.remove('navopen');
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.setAttribute('aria-label', 'Open navigation');
  if (returnFocus) menuBtn.focus();
}
menuBtn.addEventListener('click', () => (document.body.classList.contains('navopen') ? closeNav() : openNav()));
document.querySelector('.backdrop')!.addEventListener('click', () => closeNav());

// ---- Header search with live suggestions -----------------------------------------
const qInput = document.getElementById('q') as HTMLInputElement,
  suggest = document.getElementById('suggest') as HTMLElement,
  searchForm = document.getElementById('search') as HTMLFormElement;
const searchToggle = document.getElementById('search-toggle') as HTMLElement;
let sel = -1,
  sugTimer: ReturnType<typeof setTimeout> | undefined;
function openSearch(): void {
  document.body.classList.add('searchopen');
  searchToggle.setAttribute('aria-expanded', 'true');
  qInput.focus();
  qInput.select();
}
function closeSuggest(): void {
  suggest.hidden = true;
  qInput.setAttribute('aria-expanded', 'false');
  qInput.removeAttribute('aria-activedescendant');
  sel = -1;
}
function drawSuggest(): void {
  const q = qInput.value.trim();
  if (q.length < 2) return closeSuggest();
  const { total = 0, hits } = searchIndex(q, 7);
  clear(suggest);
  if (!hits.length) suggest.append(h('li', { class: 'none', role: 'presentation' }, `No matches for “${q}”.`));
  hits.forEach(({ o }, i) =>
    suggest.append(
      h(
        'li',
        { id: 'sug-' + i, role: 'option', 'aria-selected': 'false' },
        h(
          'a',
          { href: o.href, tabindex: '-1' },
          h('span', {}, o.title),
          h('span', { class: 'sk' }, o.kind),
          o.where ? h('span', { class: 'sw' }, o.where) : null,
        ),
      ),
    ),
  );
  if (total > hits.length)
    suggest.append(
      h(
        'li',
        { class: 'all', role: 'option', id: 'sug-all', 'aria-selected': 'false' },
        h('a', { href: '#/search/' + encodeURIComponent(q), tabindex: '-1' }, `See all ${total} results`),
      ),
    );
  suggest.hidden = false;
  qInput.setAttribute('aria-expanded', 'true');
  sel = -1;
}
function moveSel(d: number): void {
  const opts = [...suggest.querySelectorAll('[role=option]')];
  if (!opts.length) return;
  sel = (sel + d + opts.length) % opts.length;
  opts.forEach((o, i) => o.setAttribute('aria-selected', String(i === sel)));
  qInput.setAttribute('aria-activedescendant', opts[sel].id);
  opts[sel].scrollIntoView({ block: 'nearest' });
}
qInput.addEventListener('input', () => {
  clearTimeout(sugTimer);
  sugTimer = setTimeout(drawSuggest, 90);
});
qInput.addEventListener('focus', () => {
  if (qInput.value.trim().length >= 2) drawSuggest();
});
qInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (suggest.hidden) drawSuggest();
    moveSel(1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    moveSel(-1);
  } else if (e.key === 'Escape') {
    if (!suggest.hidden) {
      e.stopPropagation();
      closeSuggest();
    } else {
      qInput.blur();
      document.body.classList.remove('searchopen');
    }
  }
});
searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const opt = sel >= 0 && suggest.querySelectorAll('[role=option]')[sel];
  const q = qInput.value.trim();
  closeSuggest();
  qInput.blur();
  // every option drawSuggest() builds is a list item around a link with an href
  if (opt) location.hash = opt.querySelector('a')!.getAttribute('href')!;
  else if (q) go('#/search/' + encodeURIComponent(q));
});
suggest.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the field while choosing
suggest.addEventListener('click', () => {
  closeSuggest();
  qInput.blur();
});
document.addEventListener('click', (e) => {
  const target = e.target as Node | null;
  if (!searchForm.contains(target) && target !== searchToggle && !searchToggle.contains(target)) {
    closeSuggest();
    document.body.classList.remove('searchopen');
    searchToggle.setAttribute('aria-expanded', 'false');
  }
});
searchToggle.addEventListener('click', () =>
  document.body.classList.contains('searchopen')
    ? (document.body.classList.remove('searchopen'), searchToggle.setAttribute('aria-expanded', 'false'))
    : openSearch(),
);

// ---- Theme switch: auto → light → dark ------------------------------------------------
document.getElementById('theme-toggle')!.addEventListener('click', () => {
  const order: Theme[] = ['auto', 'light', 'dark'],
    t = order[(order.indexOf(store.s.settings.theme) + 1) % 3];
  store.set('theme', t);
  applyTheme();
  toast(`Theme: ${THEMES[t]}`, 'info', 1800, 'theme');
  if (location.hash.startsWith('#/settings')) settingsView();
});

window.addEventListener('hashchange', route);
// When served by the desktop launcher, tell it a page is still open so it can stop itself after the tab closes.
// On any other host the request simply fails and is ignored.
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
  // Only the launcher marks its responses; on any other server this stays quiet.
  fetch('/', { method: 'HEAD', cache: 'no-store' })
    .then((r) => {
      if (r.headers.get('X-Bench') !== '1') return;
      const ping = () => fetch('/bench-ping', { cache: 'no-store' }).catch(() => {});
      ping();
      setInterval(ping, 60000);
    })
    .catch(() => {});
}
applyTheme();
applyTextSize();
route();
