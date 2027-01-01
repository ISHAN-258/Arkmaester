// What one person gets for free in a day. Change a number here or set it in Vercel; the page shows what the server says.
const num = (k, d) => { const n = parseInt(process.env[k], 10); return Number.isFinite(n) && n >= 0 ? n : d; };
export const FREE = {
  get notes() { return num("FREE_NOTES_A_DAY", 5); },          // chapters or documents turned into notes
  get more() { return num("FREE_MORE_QUESTIONS_A_DAY", 10); }, // "more questions" for a chapter
  get asks() { return num("FREE_ASKS_A_DAY", 30); },           // messages to Ask
  get pages() { return num("FREE_PAGES", 20); },               // pages in one go
};
