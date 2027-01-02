// The assistant's server side. Holds the AI key, adds the rules, asks Claude, and keeps spending under a limit.
// Secrets to set in Supabase (Edge Functions, Secrets):
//   ANTHROPIC_API_KEY  the AI key. It is read here and never sent to the page.
//   AI_CODE            a code you choose, 12+ characters. The app has no logins yet, so this keeps strangers off your bill.
// Optional: AI_DAY_USD (2), AI_MONTH_USD (25), AI_MODEL (claude-opus-5-6), AI_EFFORT (medium)
// The table and the two counters it needs are in supabase/migrations/20270102_assistant_spend.sql
import Anthropic from "npm:@anthropic-ai/sdk@1.23.0";
import { RULES } from "./rules.ts";

const env = (k: string, d = "") => Deno.env.get(k) || d;
const ORIGINS = ["https://alecg8r.github.io"];
// Dollars per million tokens: input, cache write, cache read, output. A model that isn't here is counted at the top price.
const PRICE: Record<string, [number, number, number, number]> = {
  "claude-opus-5-6": [4, 5, 0.2, 20],
  "claude-sonnet-5-6": [2, 2.5, 0.1, 10],
  "claude-haiku-5-5": [0.1, 0.125, 0.01, 0.5],
};
const TOP: [number, number, number, number] = [8, 10, 0.8, 40];
const MAX_OUT = 8000, MAX_BOOK = 200_000, MAX_TURNS = 30, MAX_CHAT = 60_000;
type Turn = { role: "user" | "assistant"; content: string };

const cors = (req: Request) => ({
  "Access-Control-Allow-Origin": ORIGINS.includes(req.headers.get("origin") || "") ? req.headers.get("origin")! : ORIGINS[0],
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-ai-pass",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Content-Type": "application/json",
});

// Same time whether the first or the last letter is wrong
async function same(a: string, b: string) {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = [await h(a), await h(b)];
  let d = 0;
  x.forEach((v, i) => d |= v ^ y[i]);
  return d === 0;
}

function serviceKey() {
  try { const k = JSON.parse(env("SUPABASE_SECRET_KEYS", "{}")).default; if (k) return k as string; } catch { /* older projects */ }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}
async function rpc(name: string, body: unknown) {
  const key = serviceKey();
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
    method: "POST",
    // New secret keys go on apikey only. The older key is a token and goes on both.
    headers: { apikey: key, "content-type": "application/json", ...(key.startsWith("sb_") ? {} : { authorization: `Bearer ${key}` }) },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${name} ${r.status}`);
  return await r.json().catch(() => null);
}

function readBody(b: unknown): { book: string; turns: Turn[] } | null {
  const { book, turns } = (b || {}) as { book?: unknown; turns?: unknown };
  if (typeof book !== "string" || !book || !Array.isArray(turns) || !turns.length || turns.length > MAX_TURNS) return null;
  const ok = turns.every((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string" && t.content.trim());
  if (!ok || turns[0].role !== "user" || turns[turns.length - 1].role !== "user") return null;
  return { book, turns: turns.map((t) => ({ role: t.role, content: t.content })) };
}

export async function handle(req: Request): Promise<Response> {
  const H = cors(req);
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: H });
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  if (req.method !== "POST") return out(405, { code: "down" });

  const key = env("ANTHROPIC_API_KEY"), code = env("AI_CODE");
  if (!key || code.length < 12) return out(503, { code: "off" });
  if (!await same(req.headers.get("x-ai-pass") || "", code)) return out(401, { code: "pass" });

  const body = readBody(await req.json().catch(() => null));
  if (!body) return out(400, { code: "down" });
  const chat = body.turns.reduce((n, t) => n + t.content.length, 0);
  if (body.book.length > MAX_BOOK || chat > MAX_CHAT) return out(413, { code: "long" });

  const model = env("AI_MODEL", "claude-opus-5-6"), price = PRICE[model] || TOP;
  // Set aside the most this answer could cost before asking, so many messages at once can't slip past the limit
  const most = ((RULES.length + body.book.length + chat) / 2.5 * price[1] + MAX_OUT * price[3]) / 1e6;
  let held: { ok: string; day: string };
  try {
    held = await rpc("ai_reserve", { p_usd: most, p_day: Number(env("AI_DAY_USD", "2")), p_month: Number(env("AI_MONTH_USD", "25")) });
  } catch (e) {
    console.error("spend check failed", String(e)); // No count, no call
    return out(503, { code: "down" });
  }
  if (held?.ok !== "yes") return out(429, { code: held?.ok === "month" ? "month" : "day" });
  const settle = (usd: number) => rpc("ai_settle", { p_on: held.day, p_usd: usd - most }).catch((e) => console.error("settle failed", String(e)));

  try {
    const client = new Anthropic({ apiKey: key, baseURL: env("ANTHROPIC_BASE_URL") || undefined, timeout: 80_000, maxRetries: 1 });
    const msg = await client.beta.messages.create({
      model,
      max_tokens: MAX_OUT,
      // If Claude's safety filter stops a harmless message, another Claude model answers it instead
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: env("AI_EFFORT", "medium") as "low" | "medium" | "high" },
      // Rules first, then the book. Both are cached, so the next message within 5 minutes costs far less
      system: [
        { type: "text", text: RULES, cache_control: { type: "ephemeral" } },
        { type: "text", text: body.book, cache_control: { type: "ephemeral" } },
      ],
      messages: body.turns,
    });
    const u = msg.usage;
    const usd = (u.input_tokens * price[0] + (u.cache_creation_input_tokens || 0) * price[1] + (u.cache_read_input_tokens || 0) * price[2] + u.output_tokens * price[3]) / 1e6;
    await settle(usd);
    console.log(JSON.stringify({ model: msg.model, stop: msg.stop_reason, usd: +usd.toFixed(5), in: u.input_tokens, wrote: u.cache_creation_input_tokens, read: u.cache_read_input_tokens, out: u.output_tokens }));
    const text = msg.content.map((b) => b.type === "text" ? b.text : "").join("").trim();
    if (msg.stop_reason === "max_tokens" || msg.stop_reason === "refusal" || !text) return out(502, { code: msg.stop_reason === "max_tokens" ? "long" : "down" });
    return out(200, { text });
  } catch (e) {
    // A request the AI turned away costs nothing. One that broke off may have cost something, so its hold stays.
    if (e instanceof Anthropic.APIError && e.status && e.status < 500) await settle(0);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { console.error("AI key refused"); return out(503, { code: "off" }); }
    console.error("AI call failed", e instanceof Anthropic.APIError ? e.status : "", e instanceof Error ? e.message : String(e));
    return out(502, { code: "down" });
  }
}

if (import.meta.main) Deno.serve(handle);
