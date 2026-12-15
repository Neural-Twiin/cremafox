// Renders every mockup screen in EN and FR at 360×800 with headless Chromium,
// saves a PNG per screen in shots/, and prints the in-page audit (clipped
// text, sideways scroll, targets under 44 px, segment labels over 2 lines,
// dialogs taller than the viewport, rate screen fit and 4-tap check).
// Usage: CHROME=/path/to/chrome-headless-shell node render-mockups.mjs
// Exit 1 if any screen reports a problem.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const chrome = process.env.CHROME;
if (!chrome) throw new Error("Set CHROME to a Chromium or chrome-headless-shell binary");
const html = readFileSync(join(here, "mockups.html"), "utf8");
const order = JSON.parse(html.match(/const ORDER = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
mkdirSync(join(here, "shots"), { recursive: true });

const base = ["--headless", "--no-sandbox", "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=360,800", "--allow-file-access-from-files", "--virtual-time-budget=3000"];
const results = [];
for (const s of order) {
  for (const lang of ["en", "fr"]) {
    const url = `${pathToFileURL(join(here, "mockups.html"))}?s=${s}&lang=${lang}`;
    const dom = execFileSync(chrome, [...base, "--dump-dom", url], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const json = dom.match(/<pre id="audit">([^<]*)<\/pre>/)?.[1];
    const audit = json ? JSON.parse(json.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")) : { screen: s, lang, problems: ["no audit output"] };
    execFileSync(chrome, [...base, `--screenshot=${join(here, "shots", `${s}-${lang}.png`)}`, url], { stdio: "ignore" });
    results.push(audit);
  }
}

let fail = 0;
const lines = ["| Screen | Lang | Page height (px) | Problems |", "| --- | --- | --- | --- |"];
for (const r of results) {
  if (r.problems.length) fail++;
  const extra = r.tapsToRate ? ` · taps to rate: ${r.tapsToRate}, fits without scroll: ${r.fitsWithoutScroll}` : r.fitsWithoutScroll !== undefined ? ` · fits without scroll: ${r.fitsWithoutScroll}` : "";
  lines.push(`| ${r.screen} | ${r.lang} | ${r.pageHeight ?? "?"} | ${r.problems.length ? r.problems.join("; ") : "none"}${extra} |`);
}
const report = lines.join("\n");
writeFileSync(join(here, "render-report.md"), `# CREMA-4 mockup render audit (generated)\n\nChromium headless, 360×800, scale 1. ${results.length} renders, ${fail} with problems.\n\n${report}\n`);
console.log(report);
console.log(`\n${results.length} renders, ${fail} with problems`);
process.exit(fail ? 1 : 0);
