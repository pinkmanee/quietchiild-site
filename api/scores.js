// THE SHARED SCOREBOARD for the maze game: everybody's best score, by name.
// The game asks this file for the top 10, and sends a name + score when somebody saves.
// It keeps them in the Upstash database. It needs these two settings in the Vercel project
// (Settings > Environment Variables), the same two the pinkmane site uses:
//   UPSTASH_REDIS_REST_URL   and   UPSTASH_REDIS_REST_TOKEN
//   (or KV_REST_API_URL and KV_REST_API_TOKEN, if that is how they are named there)
// Without them this file answers "no database" and the game quietly keeps scores on the device instead.
const KEY = "qc:maze:scores";
const DB_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const DB_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

async function redis(cmd) {
  const r = await fetch(DB_URL, { method: "POST", headers: { Authorization: "Bearer " + DB_TOKEN, "Content-Type": "application/json" }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
async function top() {
  const a = await redis(["ZREVRANGE", KEY, 0, 9, "WITHSCORES"]), out = [];
  for (let i = 0; i < a.length; i += 2) out.push({ n: a[i], s: Number(a[i + 1]) });
  return out;
}
// NO RUDE NAMES on the scoreboard. The word lists are stored scrambled (each letter moved 13 places) so they can't be read in this file.
// RUDE_IN = not allowed anywhere inside a name.  RUDE_WORD = short ones, only not allowed as a whole word (so BASS and GRAPE are fine).
const unscramble = (t) => t.replace(/[a-z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 97 + 13) % 26 + 97)).toUpperCase().split(" ");
const RUDE_IN = unscramble("shpx shx fuvg ovgpu ovngpu phag avtt avtn avten snttbg sntbg ergneq juber fyhg qvpx pbpx chffl cravf intvan nffubyr onfgneq jnax gjng xvxr puvax tbbx genaal qlxr anmv uvgyre xxx cbea crqb cnrqb zbyrfg wvmm obbo qvyqb frzra encvfg sbpx cuhpx sipx shd"), RUDE_WORD = unscramble("nff phz snt ubr gvg gvgf nany encr fcvp pbba xlf frk abapr");
function rudeName(name) {
  const plain = String(name).toUpperCase().replace(/0/g, "O").replace(/[1!]/g, "I").replace(/3/g, "E").replace(/4/g, "A").replace(/5/g, "S").replace(/7/g, "T");   // F0CK and SH1T count too
  const letters = plain.replace(/[^A-Z]/g, ""), squeezed = letters.replace(/(.)\1+/g, "$1");                                                              // so do F U C K and FUUUCK
  if (RUDE_IN.some((w) => letters.includes(w) || (w.replace(/(.)\1+/g, "$1").length > 3 && squeezed.includes(w.replace(/(.)\1+/g, "$1"))))) return true;
  return plain.split(/[^A-Z]+/).some((w) => RUDE_WORD.includes(w)) || RUDE_WORD.includes(letters);
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!DB_URL || !DB_TOKEN) return res.status(503).json({ error: "no database" });
  try {
    if (req.method === "POST") {
      let b = req.body; if (typeof b === "string") b = JSON.parse(b);
      // a name: letters, numbers and a few signs, 10 at most. A score: a whole number the game can really give.
      const n = String((b && b.n) || "").toUpperCase().replace(/[^A-Z0-9 _.\-!]/g, "").trim().slice(0, 10) || "ANON";
      if (rudeName(n)) return res.status(400).json({ error: "bad name" });
      const s = Math.floor(Number(b && b.s));
      if (!Number.isFinite(s) || s <= 0 || s > 500000 || s % 10 !== 0) return res.status(400).json({ error: "bad score" });
      await redis(["ZADD", KEY, "GT", s, n]);   // GT = a name only moves up, never down
    }
    res.status(200).json({ top: await top() });
  } catch (e) {
    res.status(500).json({ error: "database error" });
  }
};
