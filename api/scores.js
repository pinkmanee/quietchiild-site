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
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!DB_URL || !DB_TOKEN) return res.status(503).json({ error: "no database" });
  try {
    if (req.method === "POST") {
      let b = req.body; if (typeof b === "string") b = JSON.parse(b);
      // a name: letters, numbers and a few signs, 10 at most. A score: a whole number the game can really give.
      const n = String((b && b.n) || "").toUpperCase().replace(/[^A-Z0-9 _.\-!]/g, "").trim().slice(0, 10) || "ANON";
      const s = Math.floor(Number(b && b.s));
      if (!Number.isFinite(s) || s <= 0 || s > 500000 || s % 10 !== 0) return res.status(400).json({ error: "bad score" });
      await redis(["ZADD", KEY, "GT", s, n]);   // GT = a name only moves up, never down
    }
    res.status(200).json({ top: await top() });
  } catch (e) {
    res.status(500).json({ error: "database error" });
  }
};
