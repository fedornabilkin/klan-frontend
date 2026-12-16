/** Leave space for the actual counter, including changes in its number of digits. */
export function visibleTeamTags(widths: number[], available: number, gap: number, counters: number[]): number {
  let used = 0, visible = 0;
  for (const [i, width] of widths.entries()) {
    used += width + (i ? gap : 0);
    if (used > available) break;
    const hidden = widths.length - i - 1;
    if (!hidden || used + gap + counters[String(hidden).length - 1]! <= available) visible = i + 1;
  }
  // An unusually long first name can shrink with an ellipsis.
  return widths.length ? Math.max(1, visible) : 0;
}
