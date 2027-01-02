// Opens index.html in a fake browser with the made-up data, so tests can talk to it and read what it would save.
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { demo } from "./demo.mjs";
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
export function openApp({ now = new Date(), data = demo(now), dirHits = [] } = {}) {
  const errors = [];
  const vc = new VirtualConsole(); vc.on("jsdomError", (e) => { if (!/Not implemented/.test(e.message)) errors.push(e.message); });
  let src = html.replace(/<script src="https:[^>]+><\/script>/, "<script>window.supabase={createClient:()=>({})}</script>");
  const end = "boot();\n}\n</script>";
  if (!src.includes(end)) throw new Error("index.html changed shape: no boot() at the end");
  src = src.replace(end, "window.T={S,AI,book,aiSend,aiTurns,readCard,readAnswer,parseAnswer,go,savedCard,clubKey};boot();\n}\n</script>");
  const dom = new JSDOM(src, { url: "https://app.test/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    w.localStorage.setItem("pitch.dev", JSON.stringify(data)); w.scrollTo = () => {}; w.structuredClone = structuredClone; w.matchMedia = () => ({ matches: false });
    const R = w.Date; w.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(now.getTime()); } static now() { return now.getTime() + (w.__tick = (w.__tick || 0) + 1); } };
    w.fetch = async (u) => ({ ok: true, status: 200, json: async () => (String(u).includes("/clubs?") ? dirHits : {}) });
  } });
  const w = dom.window; w.T.go("ai");
  return { w, T: w.T, $: (s) => w.document.querySelector(s), $$: (s) => [...w.document.querySelectorAll(s)], errors,
    saved: () => JSON.parse(w.localStorage.getItem("pitch.dev")),
    click: (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })) };
}
