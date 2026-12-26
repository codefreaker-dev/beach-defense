// Beach Defense leaderboard API — Cloudflare Worker + D1.
// The browser NEVER talks to D1 directly and never sees any credential.
// This Worker is the only thing holding the D1 binding (env.DB).
const ALLOWED_ORIGINS = [
  "https://retroaigames.github.io",
  "https://beach-defense.pages.dev",
  "http://localhost:8000",
  "http://127.0.0.1:8000"
];

function cors(resp, request) {
  const origin = request && request.headers.get("Origin");
  const allowed = ALLOWED_ORIGINS.includes(origin) ||
    (origin && /^https:\/\/[a-z0-9-]+\.beach-defense-test\.pages\.dev$/.test(origin));
  resp.headers.set("Access-Control-Allow-Origin", allowed ? origin : ALLOWED_ORIGINS[0]);
  resp.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  resp.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return resp;
}
function json(data, status = 200, request) {
  return cors(new Response(JSON.stringify(data), {
    status, headers: { "Content-Type": "application/json" }
  }), request);
}

export default {
  // Scheduled cleanup: delete scores from sessions inactive for 6+ months.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      env.DB.prepare(
        "DELETE FROM scores WHERE created_at < datetime('now', '-6 months')"
      ).run()
    );
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return cors(new Response(null, { status: 204 }), request);

    if (url.pathname === "/api/leaderboard" && request.method === "GET") {
      const session = (url.searchParams.get("session") || "").slice(0, 64);
      const { results } = await env.DB.prepare(
        "SELECT name, score, wave, mode, created_at FROM scores WHERE session = ?1 ORDER BY score DESC LIMIT 25"
      ).bind(session).all();
      return json({ scores: results }, 200, request);
    }

    if (url.pathname === "/api/scores" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch { return json({ error: "bad json" }, 400, request); }
      const name = String(body.name || "").trim().slice(0, 24);
      const score = Number(body.score), wave = Number(body.wave);
      const mode = ["easy", "moderate", "hard"].includes(body.mode) ? body.mode : "moderate";
      if (!name || !Number.isFinite(score) || score < 0 || score > 10000000 ||
          !Number.isInteger(wave) || wave < 1 || wave > 999) {
        return json({ error: "invalid score" }, 400, request);
      }
      // TODO before production: verify Turnstile token (body.turnstileToken)
      // with env.TURNSTILE_SECRET, and rate-limit per IP (Workers KV / WAF rule).
      const session = String(body.session || "").slice(0, 64);
      await env.DB.prepare(
        "INSERT INTO scores (name, score, wave, mode, session) VALUES (?1, ?2, ?3, ?4, ?5)"
      ).bind(name, Math.floor(score), wave, mode, session).run();
      return json({ ok: true }, 201, request);
    }

    return json({ error: "not found" }, 404, request);
  }
};
