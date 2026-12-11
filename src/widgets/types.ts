// The contract between the app and an interactive widget.
// Each file in src/widgets/ default-exports a mount function; src/widgets/registry.ts loads and calls it.

/** What the app gives a widget so that solving its challenge is recorded as progress. */
export interface WidgetContext {
  /** Call when the learner solves the widget's challenge. */
  complete(): void;
  /** True when this widget's challenge was already solved in an earlier visit. */
  isDone(): boolean;
  /** Stable identity of this widget instance within its lesson or lab. Empty on the workbench. */
  key: string;
}

/**
 * A widget's default export. `P` is the widget's own props interface: the `props` object written in lesson content.
 * Widgets are also opened from the workbench with no props and no context, so both must be optional.
 */
export type Mount<P extends object = Record<string, unknown>> = (
  el: HTMLElement,
  props?: P,
  ctx?: Partial<WidgetContext>,
) => void;
