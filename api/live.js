// Live "people online" counter. Each open app pings every 30 s with a random browser id;
// anyone not seen for 75 s drops off. Uses the Upstash Redis store connected to this project.
const BASE = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = 'mmfat:live';
const WINDOW_MS = 75000;

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!BASE || !TOKEN) return res.status(503).json({ error: 'counter not configured' });

  const q = req.query || {};
  const id = String(q.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
  const now = Date.now();
  const cmds = [];
  if (id) cmds.push(q.leave ? ['ZREM', KEY, id] : ['ZADD', KEY, String(now), id]);
  cmds.push(['ZREMRANGEBYSCORE', KEY, '-inf', String(now - WINDOW_MS)], ['ZCARD', KEY]);

  try {
    const r = await fetch(BASE.replace(/\/$/, '') + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(cmds),
    });
    if (!r.ok) throw new Error('redis ' + r.status);
    const out = await r.json();
    const live = Number(out[out.length - 1].result) || 0;
    return res.status(200).json({ live: q.leave ? live : Math.max(1, live) });
  } catch (e) {
    return res.status(502).json({ error: 'counter unavailable' });
  }
};
