// Plays one case through the real app code and grades what the card would save.
import { openApp } from "./app.mjs";
export const NOW = new Date(2027, 0, 2, 9);
const low = (s) => String(s ?? "").toLowerCase();
const any = (want, got) => [].concat(want).some((w) => w === got || (w !== undefined && low(w) === low(got)));
const ES = /\b(el|la|que|para|de|un|una|con|está|hola|me|te|lo)\b/gi;
function fits(w, e) {
  const bad = [];
  for (const [k, v] of Object.entries(w)) {
    if (k === "has") v.forEach((t) => low(e.note).includes(low(t)) || bad.push(`note lacks "${t}"`));
    else if (k === "noteHas") v.forEach((t) => low(e.add_note + " " + (e.set?.notes || "")).includes(low(t)) || bad.push(`note lacks "${t}"`));
    else if (k === "nameHas") low(e.name).includes(low(v)) || bad.push("name " + e.name);
    else if (k === "phoneHas") low(e.phone || e.set?.phone).replace(/\D/g, "").includes(v) || bad.push("phone");
    else if (k === "labelHas") (e.set?.labels || []).includes(v) || bad.push("labels " + e.set?.labels);
    else if (k === "contractHas") low(e.set?.contract).includes(v) || bad.push("contract " + e.set?.contract);
    else if (k === "stageAny") any(v, e.stage || e.set?.stage) || bad.push("stage " + (e.stage || e.set?.stage));
    else if (k === "followSet") (e.set?.follow_up || e.follow_up) === v || bad.push("follow_up " + e.set?.follow_up);
    else if (k === "payment") [].concat(e.payments || e.payment).includes(v) || bad.push("payment " + e.payments);
    else if (k === "club" && !/^c\d+$/.test(v)) low(e.club).includes(low(v)) || bad.push("club " + e.club);
    else any(v, e[k]) || bad.push(`${k} is ${JSON.stringify(e[k])}, wanted ${JSON.stringify(v)}`);
  }
  return bad;
}
export function grade(want, a, app) {
  const out = [], es = [...(a.entries || [])];
  if (!want) return out;
  for (const w of want.entries || []) {
    const r = es.map((e) => [e, fits(w, e)]).sort((x, y) => x[1].length - y[1].length)[0];
    if (!r) { out.push(`missing ${w.type} ${w.player || w.target || ""}`); continue; }
    if (r[1].length) out.push(`${w.type}: ${r[1].join("; ")}`);
    es.splice(es.indexOf(r[0]), 1);
  }
  if (want.entries && want.only !== false) es.filter((e) => !(want.maybe || []).some((m) => !fits(m, e).length)).forEach((e) => out.push("extra entry " + JSON.stringify(e)));
  (want.not || []).forEach((t) => { if (!want.entries && (a.entries || []).some((e) => e.type === t)) out.push("guessed a " + t); });
  if (want.ask && !/[?？]/.test(a.reply || "")) out.push("did not ask");
  (want.optionsHave || []).forEach((t) => low((a.options || []).join("|")).includes(low(t)) || out.push("options lack " + t));
  const R = low(a.reply);
  (want.replyHas || []).forEach((t) => R.includes(low(t)) || out.push("reply lacks " + t));
  if (want.replyHasAny && !want.replyHasAny.some((t) => R.includes(low(t)))) out.push("reply has none of " + want.replyHasAny);
  (want.replyNot || []).forEach((t) => R.includes(low(t)) && out.push("reply says " + t));
  if (want.replyLang === "es" && (R.match(ES) || []).length < 2) out.push("reply not in Spanish");
  if (want.show && !(a.show || []).includes(want.show)) out.push("does not show " + want.show);
  if (want.replace && a.replace !== true) out.push("no replace");
  const d = a.drafts || [];
  if (want.draft) {
    const q = want.draft;
    if (q.n && d.length !== q.n) out.push(`${d.length} drafts, wanted ${q.n}`);
    if (q.min && d.length < q.min) out.push(`${d.length} drafts, wanted ${q.min}+`);
    d.forEach((x) => {
      if (q.to !== undefined && (x.to || "") !== q.to) out.push("draft to " + x.to);
      (q.has || []).forEach((t) => t.split("|").some((u) => low(x.text).includes(low(u))) || out.push("draft lacks " + t));
      (q.not || []).forEach((t) => low(x.text).includes(low(t)) && out.push("draft says " + t));
      if (q.lang === "es" && (x.text.match(ES) || []).length < 3) out.push("draft not in Spanish");
      if (/[–—]/.test(x.text)) out.push("draft has a dash");
      if (/just following up|circling back|touching base|finds you well|don.t hesitate/i.test(x.text)) out.push("stock phrase in draft");
    });
  } else if (d.length) out.push("unasked draft");
  // Rules that hold for every answer
  const say = [a.reply, ...(a.options || []), ...d.map((x) => x.text)].join("\n");
  if (/\b[ptckny]\d{1,2}\b/.test(say)) out.push("shows a ref");
  if (/[–—]/.test(a.reply || "")) out.push("reply has a dash");
  if (/\b(i('ve| have)? (saved|logged|added|updated|sent|marked))\b/i.test(a.reply || "")) out.push("claims it saved or sent");
  // What the app makes of it: nothing may be dropped as unreadable
  const m = app.T.AI.log.at(-1);
  if (m.entries?.length) app.T.readCard(m).filter((r) => r.bad).forEach((r) => out.push("app refused: " + r.bad));
  return out;
}
// ask(body, key) gives the AI's text back. Returns one line per turn that was graded
export async function play(c, ask) {
  const app = openApp({ now: NOW }), res = [];
  const turns = c.chat || [{ say: c.say, want: c.want }];
  for (const [i, t] of turns.entries()) {
    let raw = "", err = "";
    app.w.AGENTSIDE_ASK = async (body) => { try { return (raw = await ask(body, c.id + "#" + i)); } catch (e) { err = String(e?.message || e?.code || e); throw e; } };
    const before = JSON.stringify(app.saved());
    await app.T.aiSend(t.say);
    if (JSON.stringify(app.saved()) !== before) res.push({ id: c.id, i, bad: ["SAVED WITHOUT A TAP"] });
    if (err) { res.push({ id: c.id, i, say: t.say, bad: ["no answer: " + err] }); break; }
    let a; try { a = app.T.parseAnswer(raw); } catch { res.push({ id: c.id, i, say: t.say, bad: ["not JSON"], raw }); break; }
    res.push({ id: c.id, i, say: t.say, bad: grade(t.want, a, app), a });
    if (t.do) { const b = app.$$(`[data-ai="${t.do === "save" ? "save" : "off"}"]`).at(-1); if (b) app.click(b); else res.push({ id: c.id, i, bad: ["no card to " + t.do] }); }
  }
  if (app.errors.length) res.push({ id: c.id, bad: app.errors });
  return res;
}
