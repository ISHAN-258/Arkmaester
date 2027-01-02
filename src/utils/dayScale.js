// A day as a scale: where on the clock each finished round lay. A session is saved with its end (ts) and its length (secs).
export const EARLY = 5;                                     // the scale begins at 5 in the morning, earlier only for people who study at night
export function partsOf(log, day) {
  return log.filter((e) => e.date === day && e.secs > 0).map((e) => { const d = new Date(e.ts), to = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; return { from: Math.max(0, to - e.secs / 3600), to }; });
}
/** First hour of the scale for these days: the same for all of them, so they can be compared. */
export const startOf = (lists) => lists.flat().reduce((a, p) => Math.min(a, Math.floor(p.from)), EARLY);
export const hourName = (h) => (h % 24 === 12 ? "12" : h === 6 || h === 15 || h === 0 ? `${h % 12 || 12} ${h < 12 ? "am" : "pm"}` : `${h % 12 || 12}`);
