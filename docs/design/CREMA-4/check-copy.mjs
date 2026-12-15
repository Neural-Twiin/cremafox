// Checks the CREMA-4 copy deck and writes copy.md (the readable deck).
// Usage: node docs/design/CREMA-4/check-copy.mjs   (exit 1 on any error)
//
// Errors: missing en/fr, placeholder mismatch, informal French (X6 list),
// French ; : ? ! without a narrow no-break space before it.
// Warnings: strings over their slot's length budget, and FR/EN ratio > 1.4 in
// tight slots (nav, segment, button, badge); both are verified in the
// rendered mockups (render-mockups.mjs).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const ctx = { globalThis: {} };
vm.runInNewContext(readFileSync(join(here, "copy.js"), "utf8"), ctx);
const copy = ctx.globalThis.CREMA_COPY;

// Character budgets per slot at a 360 px viewport (16 px body text).
const budget = { nav: 10, segment: 13, segment3: 14, badge: 24, button: 26, label: 40, title: 40, toast: 48, hint: 140, body: 200 };

// Top-level ICU argument names: "{name}" or "{name, plural, ...}".
const args = (s) => {
  const out = new Set();
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "{") {
      if (depth === 0) out.add(s.slice(i + 1).match(/^\s*(\w+)/)?.[1]);
      depth++;
    } else if (s[i] === "}") depth--;
  }
  out.delete(undefined);
  return [...out].sort().join(",");
};
const informal = /(^|[^\p{L}])(tu|toi|ton|ta|tes)(?=[^\p{L}]|$)|(^|[\s«(])t['’]/iu;
// ; : ? ! must follow U+202F, except a ratio colon between digits/braces ("1:2", "1:{x}").
const badPunct = (s) => [...s.matchAll(/(.)([;:?!])/gu)].filter(([, prev, p]) => prev !== " " && !(p === ":" && /[\d}]/.test(prev))).map((m) => m[0]);

const errors = [];
const warnings = [];
const rows = [];
for (const [key, { slot, en, fr }] of Object.entries(copy)) {
  if (!en || !fr) errors.push(`${key}: missing ${!en ? "en" : "fr"}`);
  if (args(en) !== args(fr)) errors.push(`${key}: placeholders differ (en: ${args(en)} / fr: ${args(fr)})`);
  if (informal.test(fr)) errors.push(`${key}: informal French: "${fr}"`);
  const bp = badPunct(fr);
  if (bp.length) errors.push(`${key}: French punctuation without U+202F: ${JSON.stringify(bp)}`);
  if (!(slot in budget)) errors.push(`${key}: unknown slot ${slot}`);
  const lim = budget[slot];
  for (const [lang, s] of [["en", en], ["fr", fr]]) {
    if (s.length > lim) warnings.push(`${key} (${lang}, ${slot}): ${s.length} chars > budget ${lim}`);
  }
  const ratio = fr.length / en.length;
  if (ratio > 1.4 && ["nav", "segment", "segment3", "button", "badge"].includes(slot)) warnings.push(`${key}: FR is ${ratio.toFixed(2)}× EN (${fr.length} vs ${en.length} chars, slot ${slot})`);
  rows.push({ key, slot, en, fr, ratio });
}

const esc = (s) => s.replace(/\|/g, "\\|").replace(/ /g, " ").replace(/\n/g, " ");
let md = "# CREMA-4 copy deck (generated from copy.js — do not edit by hand)\n\n";
md += `${rows.length} strings. French uses "vous"; U+202F before ; : ? ! and U+00A0 between a number and its unit.\n\n`;
md += "| Key | Slot | English | Français | FR/EN |\n| --- | --- | --- | --- | --- |\n";
for (const r of rows) md += `| \`${r.key}\` | ${r.slot} | ${esc(r.en)} | ${esc(r.fr)} | ${r.ratio.toFixed(2)} |\n`;
writeFileSync(join(here, "copy.md"), md);

const total = (l) => rows.reduce((n, r) => n + r[l].length, 0);
console.log(`strings: ${rows.length}; total chars en ${total("en")}, fr ${total("fr")} (FR/EN ${(total("fr") / total("en")).toFixed(2)})`);
console.log(`errors: ${errors.length}`);
errors.forEach((e) => console.log("  ERROR " + e));
console.log(`warnings: ${warnings.length}`);
warnings.forEach((w) => console.log("  WARN  " + w));
process.exit(errors.length ? 1 : 0);
