// The server function with a stand-in AI and a stand-in database. Run: deno test -A tests/server
import { handle } from "../../supabase/functions/assistant/index.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`); };
// deno-lint-ignore no-explicit-any
const seen: any[] = [], spend: any[] = [];
let ai: () => Response = () => new Response("{}"), reserve: () => Response = () => Response.json({ ok: "yes", day: "2027-01-02" });
const good = (x = {}) => Response.json({ id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", stop_reason: "end_turn", content: [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text: '{"reply":"hi"}' }], usage: { input_tokens: 100, cache_creation_input_tokens: 5000, cache_read_input_tokens: 0, output_tokens: 400 }, ...x });
const srv = Deno.serve({ port: 0, onListen() {} }, async (r) => {
  const p = new URL(r.url).pathname, b = await r.json();
  if (p.endsWith("/ai_reserve")) { spend.push(["hold", b, r.headers.get("apikey"), r.headers.get("authorization")]); return reserve(); }
  if (p.endsWith("/ai_settle")) { spend.push(["settle", b.p_usd]); return new Response(null, { status: 204 }); }
  seen.push({ b, key: r.headers.get("authorization"), beta: r.headers.get("anthropic-beta") }); return ai();
});
const at = `http://127.0.0.1:${srv.addr.port}`;
const set = (o: Record<string, string>) => { for (const k of ["ANTHROPIC_API_KEY", "AI_CODE", "SUPABASE_SECRET_KEYS", "SUPABASE_URL", "ANTHROPIC_BASE_URL", "AI_MODEL"]) Deno.env.delete(k); for (const k in o) Deno.env.set(k, o[k]); };
const ON = { ANTHROPIC_API_KEY: "k-test", AI_CODE: "a-long-test-code", SUPABASE_URL: at, SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}', ANTHROPIC_BASE_URL: at };
const body = { book: "THE BOOK", turns: [{ role: "user", content: "hi" }] };
const call = async (b: unknown = body, code = "a-long-test-code", origin = "https://alecg8r.github.io") => { const r = await handle(new Request("https://x/assistant", { method: "POST", headers: { "x-ai-pass": code, origin }, body: typeof b === "string" ? b : JSON.stringify(b) })); return [r.status, await r.json(), r.headers.get("access-control-allow-origin")]; };
const t = (n: string, f: () => Promise<void>) => Deno.test({ name: n, sanitizeOps: false, sanitizeResources: false, fn: async () => { seen.length = spend.length = 0; ai = () => good(); reserve = () => Response.json({ ok: "yes", day: "2027-01-02" }); set(ON); await f(); } });
t("answers, caches rules and book, counts the real cost", async () => {
  eq((await call()).slice(0, 2), [200, { text: '{"reply":"hi"}' }]); const { b, key, beta } = seen[0]; eq(key, "Bearer k-test"); eq(b.model, "claude-opus-5-6"); eq(b.output_config, { effort: "medium" }); eq(b.fallbacks, "default"); eq(beta, "server-side-fallback-2026-07-01"); eq(b.system.map((s: { cache_control: unknown }) => s.cache_control), [{ type: "ephemeral" }, { type: "ephemeral" }]); eq(b.system[1].text, "THE BOOK"); eq(b.messages, body.turns);
  const most = spend[0][1].p_usd, real = (100 * 4 + 5000 * 5 + 400 * 20) / 1e6; eq(Math.abs(spend[1][1] - (real - most)) < 1e-9, true, "settle"); eq(spend[0][1].p_day, 2); eq(spend[0][1].p_month, 25); eq(spend[0].slice(2), ["sb_secret_x", null]);
});
t("no key or a weak code means off", async () => { set({ ...ON, ANTHROPIC_API_KEY: "" }); eq((await call()).slice(0, 2), [503, { code: "off" }]); set({ ...ON, AI_CODE: "short" }); eq((await call(body, "short")).slice(0, 2), [503, { code: "off" }]); eq(seen.length, 0); });
t("wrong code never reaches the AI", async () => { eq((await call(body, "nope")).slice(0, 2), [401, { code: "pass" }]); eq((await call(body, ""))[0], 401); eq([seen.length, spend.length], [0, 0]); });
t("over the limit, or no way to count, means no call", async () => { reserve = () => Response.json({ ok: "day", day: "x" }); eq((await call()).slice(0, 2), [429, { code: "day" }]); reserve = () => Response.json({ ok: "month", day: "x" }); eq((await call()).slice(0, 2), [429, { code: "month" }]); reserve = () => new Response("{}", { status: 500 }); eq((await call()).slice(0, 2), [503, { code: "down" }]); reserve = () => Response.json(null); eq((await call())[0], 429); eq(seen.length, 0); });
t("bad or huge requests are turned away first", async () => { for (const b of ["{", {}, { book: "x", turns: [] }, { book: "x", turns: [{ role: "system", content: "x" }] }, { book: "x", turns: [{ role: "user", content: "a" }, { role: "assistant", content: "b" }] }, { book: "x", turns: Array(31).fill(body.turns[0]) }]) eq((await call(b))[0], 400); eq((await call({ ...body, book: "x".repeat(200_001) })).slice(0, 2), [413, { code: "long" }]); eq([seen.length, spend.length], [0, 0]); });
t("AI trouble gives a plain code and frees the hold", async () => { ai = () => Response.json({ type: "error", error: { type: "authentication_error", message: "bad key" } }, { status: 401 }); eq((await call()).slice(0, 2), [503, { code: "off" }]); eq(spend[1][1] < 0, true); ai = () => good({ stop_reason: "max_tokens" }); eq((await call()).slice(0, 2), [502, { code: "long" }]); ai = () => good({ stop_reason: "refusal", content: [] }); eq((await call()).slice(0, 2), [502, { code: "down" }]); });
t("only the app's own page may call it from a browser", async () => { eq((await call(body, "nope", "https://evil.test"))[2], "https://alecg8r.github.io"); });
