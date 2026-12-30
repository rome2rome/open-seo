/** Number and delta formatting shared by the weekly report's sections. Every
 *  metric delta is an Up/Down pair with one side empty so the Loops template
 *  colours Up green and Down red. */

export type Delta = { up: string; down: string };

export const integer = new Intl.NumberFormat("en-US");

export function plural(count: number, noun: string) {
  return `${integer.format(count)} ${noun}${count === 1 ? "" : "s"}`;
}

// Zero counts as Up: "No change" shouldn't read as bad news.
export function toDelta(change: number, text: string) {
  return change >= 0 ? { gain: text, drop: "" } : { gain: "", drop: text };
}

export function metricDelta(change: number, text: string): Delta {
  const { gain, drop } = toDelta(change, text);
  return { up: gain, down: drop };
}

export function sign(change: number) {
  return change > 0 ? "+" : change < 0 ? "−" : "";
}

export function pointDelta(current: number, previous: number) {
  const change = Math.round((current - previous) * 1000) / 10;
  if (change === 0) return metricDelta(0, "No change");
  return metricDelta(
    change,
    `${sign(change)}${Math.abs(change).toFixed(1)} pts`,
  );
}
