// A stranger opens the live site for the first time, looks around, and must be shown the arrow guide once. Nothing is saved online.
import { chromium, devices } from "playwright";
const b = await chromium.launch(); let failed = 0;
for (const [name, opts] of [["phone", devices["Pixel 7"]], ["laptop", { viewport: { width: 1366, height: 650 } }]]) {
  const p = await (await b.newContext(opts)).newPage();
  await p.goto("https://arkmaester.vercel.app"); await p.waitForTimeout(3500);
  for (const t of ["Skip the tour", "Just me", "I am a student", "Skip for now"]) { await p.click(`text=${t}`); await p.waitForTimeout(1200); }
  await p.click(".setup .auth-submit");
  const start = Date.now(); let after = 0;
  while (!after && Date.now() - start < 30e3) {
    if (await p.locator(".guide").count()) after = (Date.now() - start) / 1000;
    else { await p.mouse.move(180, 300); if (Date.now() - start < 4000) await p.mouse.wheel(0, 60).catch(() => {}); await p.waitForTimeout(400); }
  }
  const seen = [];
  while (await p.locator(".guide .btn-p").count()) { seen.push(await p.locator(".guide-text b").textContent()); await p.click(".guide .btn-p"); await p.waitForTimeout(500); }
  await p.reload(); await p.waitForTimeout(11e3);
  const again = await p.locator(".guide").count();
  console.log(`NEWCOMER ${name}: guide after ${after || "NEVER"} s, ${seen.length} steps (${seen.join(" / ")}), again after reload: ${again ? "YES" : "no"}`);
  if (!after || seen.length < 6 || again) failed = 1;
}
// the numbers shown to everyone, and that they are only totals
const r = await fetch("https://arkmaester.vercel.app/api/stats"), n = await r.json().catch(() => ({}));
console.log(`NUMBERS ${r.status} ${JSON.stringify(n)}`);
if (!r.ok || !(n.accounts > 0) || n.week > n.accounts || Object.keys(n).sort().join() !== "accounts,at,studying,week") failed = 1;
await b.close(); process.exit(failed);
