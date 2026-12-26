// Beach Defense leaderboard API — Cloudflare Worker + D1.
// The browser NEVER talks to D1 directly and never sees any credential.
// This Worker is the only thing holding the D1 binding (env.DB).
const ALLOWED_ORIGINS = [
  "https://retroaigames.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000"
];
const SESSION_RE = /^[a-z0-9]{12,64}$/i;
const MAX_BODY_BYTES = 1024;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_POSTS = 10;
const ipHits = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  if (ipHits.size > 500) {
    for (const [key, entry] of ipHits) {
      if (now - entry.start > RATE_WINDOW_MS) ipHits.delete(key);
    }
  }
  const entry = ipHits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    ipHits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_MAX_POSTS;
}

function cors(resp, request) {
  const origin = request && request.headers.get("Origin");
  const allowed = origin && (
    ALLOWED_ORIGINS.includes(origin) ||
    /^https:\/\/[a-z0-9-]+\.beach-defense-test\.pages\.dev$/.test(origin)
  );
  resp.headers.set("Vary", "Origin");
  if (allowed) {
    resp.headers.set("Access-Control-Allow-Origin", origin);
  }
  resp.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  resp.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return resp;
}

function json(data, status = 200, request) {
  return cors(new Response(JSON.stringify(data), {
    status, headers: { "Content-Type": "application/json" }
  }), request);
}

async function verifyTurnstile(token, ip, secret) {
  if (!token || typeof token !== "string") return false;
  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", token);
  if (ip) form.set("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form
  });
  if (!res.ok) return false;
  const out = await res.json();
  return !!out.success;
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
      const session = (url.searchParams.get("session") || "").trim();
      if (!SESSION_RE.test(session)) {
        return json({ error: "invalid session" }, 400, request);
      }
      const { results } = await env.DB.prepare(
        "SELECT name, score, wave, mode, created_at FROM scores WHERE session = ?1 ORDER BY score DESC LIMIT 25"
      ).bind(session).all();
      return json({ scores: results }, 200, request);
    }

    if (url.pathname === "/api/scores" && request.method === "POST") {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      // Best-effort per-isolate rate limit; pair with a Cloudflare WAF rule for global limits.
      if (isRateLimited(ip)) {
        return json({ error: "rate limit exceeded" }, 429, request);
      }

      const contentLength = Number(request.headers.get("Content-Length") || 0);
      if (contentLength > MAX_BODY_BYTES) {
        return json({ error: "payload too large" }, 413, request);
      }

      let rawBody;
      try { rawBody = await request.text(); } catch { return json({ error: "bad body" }, 400, request); }
      if (rawBody.length > MAX_BODY_BYTES) {
        return json({ error: "payload too large" }, 413, request);
      }

      let body;
      try { body = JSON.parse(rawBody); } catch { return json({ error: "bad json" }, 400, request); }
      if (!body || typeof body !== "object") {
        return json({ error: "bad json" }, 400, request);
      }

      const name = String(body.name || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 24);
      const score = Number(body.score);
      const wave = Number(body.wave);
      const mode = ["easy", "moderate", "hard"].includes(body.mode) ? body.mode : "moderate";
      const session = String(body.session || "").trim();

      if (!SESSION_RE.test(session)) {
        return json({ error: "invalid session" }, 400, request);
      }
      if (!name || !Number.isFinite(score) || score < 0 || score > 10000000 ||
          !Number.isInteger(wave) || wave < 1 || wave > 999) {
        return json({ error: "invalid score" }, 400, request);
      }

      if (env.TURNSTILE_SECRET) {
        const ok = await verifyTurnstile(body.turnstileToken, ip, env.TURNSTILE_SECRET);
        if (!ok) return json({ error: "captcha failed" }, 403, request);
      }

      await env.DB.prepare(
        "INSERT INTO scores (name, score, wave, mode, session) VALUES (?1, ?2, ?3, ?4, ?5)"
      ).bind(name, Math.floor(score), wave, mode, session).run();
      return json({ ok: true }, 201, request);
    }

    return json({ error: "not found" }, 404, request);
  }
};
