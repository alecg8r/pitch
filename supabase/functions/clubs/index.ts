// Club directory from public Transfermarkt pages.
// ?q=name        search clubs anywhere
// ?country=ID    leagues in a country (Transfermarkt country id)
// ?league=CODE   clubs in a league

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Content-Type": "application/json",
};
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const TM = "https://www.transfermarkt.com";
const strip = (s: string) =>
  s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#039;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const logo = (id: string) => `https://tmssl.akamaized.net/images/wappen/head/${id}.png`;

async function get(path: string) {
  const r = await fetch(TM + path, { headers: { "User-Agent": UA, "Accept": "text/html", "Accept-Language": "en-US,en;q=0.9" } });
  if (!r.ok) throw new Error("Transfermarkt said " + r.status);
  return await r.text();
}
const rows = (block: string) => block.split(/<tr[\s>]/i).slice(1);

async function search(q: string) {
  const html = await get(`/schnellsuche/ergebnis/schnellsuche?query=${encodeURIComponent(q)}`);
  // the clubs box is the one whose header mentions clubs
  const boxes = html.split(/<div class="box">/i);
  const box = boxes.find((b) => /for clubs|Clubs/i.test(b.slice(0, 600)) && /\/startseite\/verein\//.test(b)) || "";
  const out: unknown[] = [];
  const seen = new Set<string>();
  for (const r of rows(box)) {
    const m = r.match(/href="\/([^"\/]+)\/startseite\/verein\/(\d+)"[^>]*title="([^"]+)"/i) ||
      r.match(/title="([^"]+)"[^>]*href="\/([^"\/]+)\/startseite\/verein\/(\d+)"/i);
    if (!m) continue;
    const [slug, id, name] = m[0].startsWith("href") ? [m[1], m[2], m[3]] : [m[2], m[3], m[1]];
    if (seen.has(id)) continue;
    seen.add(id);
    const flag = (r.match(/<img[^>]*flaggenrahmen[^>]*>/i) || [])[0] || "";
    const country = (flag.match(/title="([^"]+)"/i) || [])[1] || "";
    const league = strip((r.match(/\/startseite\/wettbewerb\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i) || [])[1] || "");
    out.push({ id, name: strip(name), country, league, logo: logo(id), tm: `${TM}/${slug}/startseite/verein/${id}` });
    if (out.length >= 15) break;
  }
  return out;
}

function links(block: string, kind: string) {
  const out: { slug: string; id: string; title: string; text: string }[] = [];
  const re = new RegExp(`<a\\s[^>]*href="\\/([^"\\/]+)\\/startseite\\/${kind}\\/([A-Za-z0-9]+)[^"]*"[^>]*>([\\s\\S]*?)<\\/a>`, "gi");
  for (const m of block.matchAll(re)) {
    const tag = m[0].slice(0, m[0].indexOf(">") + 1);
    const title = (tag.match(/title="([^"]+)"/i) || [])[1] || "";
    out.push({ slug: m[1], id: m[2], title: strip(title), text: strip(m[3]) });
  }
  return out;
}

async function leagues(country: string) {
  const html = await get(`/wettbewerbe/national/wettbewerbe/${country}`);
  const i = html.indexOf('class="items"');
  const block = i >= 0 ? html.slice(i) : html;
  const out: unknown[] = [];
  const seen = new Set<string>();
  const countryName = strip((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "");
  for (const l of links(block, "wettbewerb")) {
    const name = l.title || l.text;
    if (!name || seen.has(l.id) || /\(|playoff|cup|copa|pokal|tournament|youth|júnior|junior|u\d\d|women|reserve|liguilla|fall season|spring season|lower table|round/i.test(name)) continue;
    seen.add(l.id);
    out.push({ code: l.id.toUpperCase(), name });
    if (out.length >= 12) break;
  }
  return { country: countryName, leagues: out };
}

async function clubs(code: string) {
  const html = await get(`/x/startseite/wettbewerb/${code}`);
  const i = html.indexOf('class="items"');
  const block = i >= 0 ? html.slice(i, html.indexOf("</table>", i)) : html;
  const name = strip((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "");
  const out: unknown[] = [];
  const seen = new Set<string>();
  for (const l of links(block, "verein")) {
    const nm = l.title || l.text;
    if (!nm || seen.has(l.id)) continue;
    seen.add(l.id);
    out.push({ id: l.id, name: nm, league: name, logo: logo(l.id), tm: `${TM}/${l.slug}/startseite/verein/${l.id}` });
  }
  return { league: name, clubs: out };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const u = new URL(req.url);
    const q = (u.searchParams.get("q") || "").trim().slice(0, 60);
    const country = (u.searchParams.get("country") || "").replace(/\D/g, "");
    const league = (u.searchParams.get("league") || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
    let data: unknown;
    if (q) data = await search(q);
    else if (country) data = await leagues(country);
    else if (league) data = await clubs(league);
    else return new Response(JSON.stringify({ error: "Give q, country or league" }), { status: 400, headers: CORS });
    return new Response(JSON.stringify(data), { headers: { ...CORS, "Cache-Control": "public, max-age=86400" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 502, headers: CORS });
  }
});
