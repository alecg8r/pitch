// The app's side: what shows, what saves, and that nothing saves without a tap. No AI is called.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openApp } from "./app.mjs";
import { NOW, play } from "./check.mjs";
import { cases } from "./cases.mjs";
const start = (answers, opt = {}) => {
  const app = openApp({ now: NOW, ...opt }); let i = 0;
  app.bodies = [];
  app.w.AGENTSIDE_ASK = async (b) => { app.bodies.push(b); const a = answers[Math.min(i++, answers.length - 1)]; if (a instanceof Function) return a(); return typeof a === "string" ? a : JSON.stringify(a); };
  app.say = (t) => app.T.aiSend(t); app.btn = (a) => app.$$(`[data-ai="${a}"]`).at(-1); app.text = () => app.$("#view").textContent;
  return app;
};
const deal = (d, p, c) => d.pitches.find((x) => x.player === p && x.club === c);
const LOG = { reply: "Here's the Port Haven call.", entries: [{ type: "log", player: "p1", club: "c1", via: "Call", note: "Wants <b>film</b>", stage: "trial", follow_up: "2027-01-07" }] };

test("nothing is saved until Save, and Save writes the same shape as the form", async () => {
  const a = start([LOG]), before = JSON.stringify(a.saved());
  await a.say("x"); assert.equal(JSON.stringify(a.saved()), before); assert.match(a.text(), /Ellery Boone, Port Haven FC/); assert.match(a.text(), /was Interested/);
  assert.equal(a.$("#view b b"), null, "text from the AI is never markup");
  a.click(a.btn("save"));
  const d = deal(a.saved(), "P1", "C1"); assert.equal(d.stage, "trial"); assert.equal(d.next, "2027-01-07"); assert.equal(d.touches.length, 3);
  assert.deepEqual(d.touches[0], { date: "2027-01-02", type: "Call", note: "Wants <b>film</b>" }); assert.match(a.text(), /Saved/); assert.equal(a.btn("save"), undefined); assert.deepEqual(a.errors, []);
});
test("Cancel saves nothing, and the AI is told", async () => {
  const a = start([LOG, { reply: "ok" }]), before = JSON.stringify(a.saved()); await a.say("x"); a.click(a.btn("off")); assert.equal(JSON.stringify(a.saved()), before);
  await a.say("y"); assert.match(a.bodies[1].turns.at(-1).content, /^\[App\] The agent cancelled/); assert.equal(JSON.stringify(a.saved()), before);
});
test("Undo puts back exactly what was there", async () => {
  const strip = (d) => JSON.stringify(d, (k, v) => k === "updated" ? 0 : v), sort = (d) => Object.fromEntries(Object.keys(d).sort().map((k) => [k, Array.isArray(d[k]) ? d[k].sort((x, y) => x.id < y.id ? -1 : 1) : d[k]]));
  const a = start([{ reply: "r", entries: [LOG.entries[0], { type: "log", player: "p3", club: "Fort Kessler", via: "Text", note: "n" }, { type: "cost", what: "Hotel", amount: 212, player: "p1" }, { type: "add_player", name: "Andre Fontaine", pos: "RB" }] }]);
  const before = strip(sort(a.saved())); await a.say("x"); a.click(a.btn("save")); assert.notEqual(strip(sort(a.saved())), before); assert.ok(a.saved().clubs.some((c) => c.name === "Fort Kessler"));
  a.click(a.btn("undo")); assert.equal(strip(sort(a.saved())), before); assert.match(a.text(), /Taken back/);
});
test("Undo leaves alone what was changed by hand since", async () => {
  const a = start([LOG]); await a.say("x"); a.click(a.btn("save")); const d = a.T.S.pitches.find((x) => x.id === "D1"); d.updated += 5; d.stage = "offer"; a.click(a.btn("undo")); assert.equal(a.T.S.pitches.find((x) => x.id === "D1").stage, "offer");
});
test("one line can be left out, and a second tap on Save does nothing more", async () => {
  const a = start([{ reply: "r", entries: [LOG.entries[0], { type: "cost", what: "Hotel", amount: 212 }] }]); await a.say("x"); a.click(a.$$('[data-ai="drop"]')[1]); const s = a.btn("save"); a.click(s); a.click(s);
  assert.equal(a.saved().costs.length, 1); assert.equal(deal(a.saved(), "P1", "C1").touches.length, 3);
});
test("refs that don't exist, bad dates and made-up stages can't get in", async () => {
  const a = start([{ reply: "r", entries: [{ type: "log", player: "p99", club: "c1", note: "x" }, { type: "log", player: "p1", club: "c99", note: "x" }, { type: "log", player: "p1", club: "c1", note: "x", stage: "married", follow_up: "2020-01-01", date: "2030-01-01" }, { type: "wipe" }, null, { type: "cost", what: "x", amount: -5 }, { type: "__proto__" }] }]);
  await a.say("x"); assert.equal(a.$$(".bad").length, 3); a.click(a.btn("save")); const d = deal(a.saved(), "P1", "C1"); assert.equal(d.stage, "interested"); assert.equal(d.next, "2027-01-05"); assert.equal(d.touches[0].date, "2027-01-02"); assert.equal(a.saved().costs.length, 1);
});
test("a new club gets its crest only on an exact name", async () => {
  const hit = { id: "777", name: "Fort Kessler FC", league: "USL League One", country: "USA", logo: "https://x.test/1.png", tm: "https://x.test/c" };
  for (const [hits, want] of [[[hit], "777"], [[{ ...hit, name: "Fort Kessler United Reserves" }], undefined]]) {
    const a = start([{ reply: "r", entries: [{ type: "log", player: "p5", club: "Fort Kessler", note: "n" }, { type: "add_contact", club: "Fort Kessler", name: "Al Reyes", phone: "555 010 0150" }] }], { dirHits: hits });
    await a.say("x"); await new Promise((r) => setTimeout(r, 5)); a.click(a.btn("save")); const c = a.saved().clubs.filter((x) => /Fort Kessler/.test(x.name)); assert.equal(c.length, 1); assert.equal(c[0].tmId, want); assert.equal(c[0].contacts.at(-1).name, "Al Reyes"); assert.equal(a.saved().pitches.filter((p) => p.club === c[0].id).length, 1);
  }
});
test("a club typed without FC is the one already there", async () => { const a = start([{ reply: "r", entries: [{ type: "log", player: "p5", club: "port haven", note: "n" }] }]); await a.say("x"); a.click(a.btn("save")); assert.equal(a.saved().clubs.length, 6); assert.ok(deal(a.saved(), "P5", "C1")); });
test("a correction replaces the waiting card", async () => { const a = start([LOG, { reply: "r", replace: true, entries: [{ ...LOG.entries[0], player: "p3" }] }]); await a.say("x"); await a.say("no the other"); assert.equal(a.$$('[data-ai="save"]').length, 1); a.click(a.btn("save")); assert.ok(deal(a.saved(), "P3", "C1")); assert.equal(deal(a.saved(), "P1", "C1").touches.length, 2); });
test("fixing a saved card takes it back first", async () => { const a = start([LOG, { reply: "r", entries: [{ ...LOG.entries[0], player: "p3" }, { type: "undo" }] }]); await a.say("x"); a.click(a.btn("save")); await a.say("wrong one"); a.click(a.btn("save")); assert.equal(deal(a.saved(), "P1", "C1").touches.length, 2); assert.equal(deal(a.saved(), "P1", "C1").stage, "interested"); assert.ok(deal(a.saved(), "P3", "C1")); });
test("money: installments, part payments and deal commission add up", async () => {
  const a = start([{ reply: "r", entries: [{ type: "owed", player: "p3", amount: 1000, parts: 3, every: "month", due: "2027-01-31" }, { type: "paid", payments: ["y1"], amount: 400, rest_due: "2027-02-01" }, { type: "deal_money", player: "p4", club: "c2", salary: 48000, years: 2, pct: 5, payer: "club" }] }]);
  await a.say("x"); a.click(a.btn("save")); const s = a.saved(), o = s.comms.find((c) => c.player === "P3").deal.pays; assert.deepEqual(o.map((p) => [p.amt, p.due]), [[333.33, "2027-01-31"], [333.33, "2027-02-28"], [333.34, "2027-03-31"]]);
  const j = deal(s, "P6", "C3").deal.pays; assert.deepEqual(j.map((p) => [p.amt, p.paid]), [[750, "2026-11-05"], [400, "2027-01-02"], [350, ""], [750, ""]]); assert.equal(deal(s, "P4", "C2").deal.pays[0].amt, 4800); assert.equal(a.$(".bad"), null);
});
test("a target who signs moves to the roster", async () => { const a = start([{ reply: "r", entries: [{ type: "sign_target", target: "t1" }] }]); await a.say("x"); a.click(a.btn("save")); assert.ok(a.saved().players.some((p) => p.name === "Kwame Asante")); assert.equal(a.saved().targets.find((t) => t.id === "T1").stage, "Signed"); });
test("drafts: the right number, the film link, edits kept, nothing sent or saved", async () => {
  const a = start([{ reply: "r", drafts: [{ to: "k1", player: "p1", club: "c1", text: "Hey Jordan, here's the film: {film}" }, { player: "p4", text: "Film: {film}" }] }]), before = JSON.stringify(a.saved()); await a.say("x");
  const [l1, l2] = a.$$("[data-wa]"); assert.match(l1.href, /^https:\/\/wa\.me\/15550100101\?text=/); assert.equal(new URL(l1.href).searchParams.get("text"), "Hey Jordan, here's the film: https://example.com/film/ellery-boone"); assert.match(l2.href, /^https:\/\/wa\.me\/\?text=Film%3A$/); assert.match(a.text(), /no link saved/);
  const t = a.$("[data-dr]"); t.value = "My own words"; t.dispatchEvent(new a.w.Event("input", { bubbles: true })); assert.match(a.$("[data-wa]").href, /My%20own%20words$/); assert.equal(JSON.stringify(a.saved()), before);
});
test("phone numbers, emails and links never leave the phone", async () => { const a = start([{ reply: "ok" }]); await a.say("hi"); const b = JSON.stringify(a.bodies[0]); for (const x of ["555 010", "@example.com", "https://"]) assert.ok(!b.includes(x), x); assert.match(b, /phone yes/); });
test("trouble: each kind gets plain words, a retry, and keeps the message", async () => {
  for (const [code, re] of [["net", /No connection/], ["day", /today's AI limit/], ["off", /isn't switched on/], ["pass", /assistant code/], ["weird", /didn't answer/]]) { const a = start([() => { throw { code }; }]); const before = JSON.stringify(a.saved()); await a.say("hello there"); assert.match(a.text(), re); assert.match(a.text(), /hello there/); assert.equal(JSON.stringify(a.saved()), before); }
  const a = start(["{broken", LOG]); await a.say("x"); assert.match(a.text(), /garbled/); a.click(a.btn("again")); await new Promise((r) => setTimeout(r, 5)); assert.ok(a.btn("save")); assert.equal(a.bodies[1].turns.length, 1);
});
test("an empty app still works", async () => { const a = start([{ reply: "Nothing in the app yet." }], { data: { players: [], clubs: [], pitches: [], targets: [], costs: [], comms: [], settings: {} } }); assert.match(a.text(), /What happened/); await a.say("hi"); assert.match(a.bodies[0].book, /ROSTER: empty/); assert.deepEqual(a.errors, []); });
test("the other screens still draw", async () => { const a = openApp({ now: NOW }); for (const t of ["home", "roster", "targets", "clubs", "tracker", "money", "ai"]) { a.T.go(t); await new Promise((r) => setTimeout(r, 20)); assert.ok(a.$("#view").textContent.length > 20, t); assert.equal(a.$("#ask").style.display, t === "ai" ? "block" : "none"); } assert.deepEqual(a.errors, []); });
test("recorded answers still pass every check", async () => { const A = JSON.parse(readFileSync(new URL("./answers.json", import.meta.url))), bad = []; for (const c of cases) for (const r of await play(c, async (_, k) => { if (!A[k]) throw new Error("no recorded answer"); return JSON.stringify(A[k]); })) if (r.bad.length) bad.push(r.id + ": " + r.bad.join(", ")); assert.deepEqual(bad, []); });
