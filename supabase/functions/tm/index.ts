// Reads one public Transfermarkt profile and returns the fields the app needs.
// Called once per player an agent adds. Accepts ?url= or ?id=.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Content-Type": "application/json",
};

const POS: Record<string, string> = {
  "goalkeeper": "GK", "centre-back": "CB", "left-back": "LB", "right-back": "RB",
  "defensive midfield": "CDM", "central midfield": "CM", "attacking midfield": "CAM",
  "left midfield": "LM", "right midfield": "RM", "left winger": "LW", "right winger": "RW",
  "second striker": "SS", "centre-forward": "ST",
};
const GRP: Record<string, string> = { goalkeeper: "Goalkeeper", defender: "Defender", midfield: "Midfielder", attack: "Forward" };

const strip = (s: string) =>
  s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#039;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

function field(html: string, label: string): string {
  const re = new RegExp(
    `info-table__content--regular[^>]*>\\s*${label}[\\s\\S]*?info-table__content--bold[^>]*>([\\s\\S]*?)</span>`,
    "i",
  );
  const m = html.match(re);
  return m ? m[1] : "";
}

function parse(html: string) {
  const out: Record<string, unknown> = {};
  // name
  const h1 = html.match(/<h1 class="data-header__headline-wrapper[^"]*">([\s\S]*?)<\/h1>/i);
  if (h1) out.name = strip(h1[1].replace(/<span class="data-header__shirt-number[\s\S]*?<\/span>/i, ""));
  // birth
  const dob = strip(field(html, "Date of birth"));
  const y = dob.match(/(19|20)\d{2}/);
  if (y) out.born = y[0];
  if (dob) out.dob = dob.replace(/\(\d+\)/, "").trim();
  // citizenship
  const cit = field(html, "Citizenship");
  const flags = [...cit.matchAll(/title="([^"]+)"/g)].map((m) => m[1]);
  out.citizenship = flags.length ? [...new Set(flags)] : strip(cit).split(/\s{2,}/).filter(Boolean);
  // positions
  const main = [...html.matchAll(/detail-position__position[^>]*>([^<]+)</g)].map((m) => strip(m[1]).toLowerCase());
  const posTxt = strip(field(html, "Position")).toLowerCase();
  const all = main.length ? main : [posTxt.split(" - ").pop() || ""];
  const codes = [...new Set(all.map((p) => POS[p]).filter(Boolean))];
  if (codes.length) out.pos = codes.join("/");
  const g = Object.keys(GRP).find((k) => posTxt.startsWith(k) || (posTxt.includes(k) && k !== "midfield")) ||
    (posTxt.includes("midfield") ? "midfield" : "");
  if (g) out.grp = GRP[g];
  // foot, height
  const foot = strip(field(html, "Foot"));
  if (foot) out.foot = foot;
  const ht = strip(field(html, "Height"));
  if (ht) out.height = ht;
  // club + contract
  const club = strip(field(html, "Current club"));
  const contract = strip(field(html, "Contract expires"));
  const lastClub = strip((html.match(/Last club:[\s\S]*?<a[^>]*title="([^"]+)"/i) || [])[1] || "");
  const without = /without club|retired|career break/i.test(club) || (!club && !!lastClub);
  if (without) {
    out.status = "Free Agent";
    if (lastClub) out.club = "Ex-" + lastClub;
  } else if (club) {
    out.club = club;
    out.status = /university|college|\bU\b|state\b/i.test(club) ? "College" : "Pro";
  }
  if (contract && contract !== "-") out.contract = contract;
  const agent = strip(field(html, "Player agent"));
  if (agent && agent !== "-") out.agent = agent.replace(/\s*\?\s*$/, "");
  // photo
  const tag = (html.match(/<img[^>]*data-header__profile-image[^>]*>/i) || [])[0] || "";
  const src = (tag.match(/\ssrc="([^"]+)"/i) || [])[1] || "";
  if (/^https:\/\//.test(src) && !/default/i.test(src)) out.photoUrl = src;
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const u = new URL(req.url);
    let body: Record<string, string> = {};
    if (req.method === "POST") body = await req.json().catch(() => ({}));
    const src = body.url || u.searchParams.get("url") || "";
    const id = (body.id || u.searchParams.get("id") || (src.match(/spieler\/(\d+)/) || [])[1] || "").replace(/\D/g, "");
    if (!id) return new Response(JSON.stringify({ error: "Need a Transfermarkt player link" }), { status: 400, headers: CORS });
    const slug = ((src.match(/transfermarkt\.[a-z.]+\/([^/]+)\/profil/i) || [])[1] || "player").replace(/[^a-z0-9-]/gi, "");
    const res = await fetch(`https://www.transfermarkt.com/${slug}/profil/spieler/${id}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    if (!res.ok) return new Response(JSON.stringify({ error: "Transfermarkt said " + res.status }), { status: 502, headers: CORS });
    const html = await res.text();
    const data = parse(html);
    data.tm = `https://www.transfermarkt.com/${slug}/profil/spieler/${id}`;
    if (u.searchParams.get("debug")) {
      const i = html.indexOf("data-header__profile");
      data.debug = html.slice(Math.max(0, i - 300), i + 400);
    }
    if (typeof data.photoUrl === "string") {
      try {
        const big = (data.photoUrl as string).replace("/portrait/small/", "/portrait/big/").replace("/portrait/medium/", "/portrait/big/");
        const im = await fetch(big, { headers: { "User-Agent": "Mozilla/5.0", "Referer": "https://www.transfermarkt.com/" } });
        if (im.ok && (im.headers.get("content-type") || "").startsWith("image/")) {
          const buf = new Uint8Array(await im.arrayBuffer());
          let bin = "";
          for (let k = 0; k < buf.length; k += 8192) bin += String.fromCharCode(...buf.subarray(k, k + 8192));
          data.photo = `data:${im.headers.get("content-type")};base64,` + btoa(bin);
        }
      } catch (_) { /* keep going without a photo */ }
    }
    return new Response(JSON.stringify(data), { headers: CORS });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: CORS });
  }
});
