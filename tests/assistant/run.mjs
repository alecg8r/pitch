// Runs every test message against the real AI, through the deployed function. Costs about $2, so raise AI_DAY_USD to 5 for the day first.
//   AI_CODE=your-code node run.mjs            all of them
//   AI_CODE=your-code node run.mjs log- w-    only the ids that start that way
import { writeFileSync } from "node:fs";
import { cases } from "./cases.mjs";
import { play } from "./check.mjs";
const URL_ = process.env.AI_URL || "https://mlacwrmygejbisapgfug.supabase.co/functions/v1/assistant";
if (!process.env.AI_CODE) { console.error("Set AI_CODE first"); process.exit(1); }
const want = process.argv.slice(2), todo = cases.filter((c) => !want.length || want.some((w) => c.id.startsWith(w)));
const got = {}; let good = 0, n = 0, ms = 0;
const ask = async (body, key) => {
  const t = Date.now(), r = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json", "x-ai-pass": process.env.AI_CODE }, body: JSON.stringify(body) });
  const j = await r.json(); ms += Date.now() - t; if (!r.ok) throw new Error(r.status + " " + j.code); got[key] = JSON.parse(j.text.slice(j.text.indexOf("{"), j.text.lastIndexOf("}") + 1)); return j.text;
};
const one = async (c) => { for (const r of await play(c, ask)) { n++; if (r.bad.length) console.log(`${r.id}#${r.i}  ${r.say || ""}\n   ${r.bad.join("\n   ")}\n   ${JSON.stringify(r.a)}`); else good++; } };
if (todo.length) await one(todo[0]); // First one alone, so the rest can reuse its cache
const q = todo.slice(1); await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()); }));
console.log(`${good} of ${n} passed, ${(ms / Math.max(1, Object.keys(got).length) / 1000).toFixed(1)}s each`);
writeFileSync(new URL("./last-run.json", import.meta.url), JSON.stringify(got, null, 1));
