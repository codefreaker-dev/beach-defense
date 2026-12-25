# Leaderboard (Cloudflare D1) — TEST PATH, not merged to game yet

## Secure architecture
GitHub Pages is static hosting: anything in the page is public.
Therefore the browser must NEVER hold D1 credentials or talk to D1 directly.

    Browser (GitHub Pages) --HTTPS--> Cloudflare Worker --binding--> D1 (SQLite)

- The Worker holds the D1 binding (`env.DB`); no keys in frontend code.
- CORS locked to https://retroaigames.github.io.
- Server-side validation of name/score/wave/mode (client values are untrusted).
- Before production: Turnstile captcha token verification + per-IP rate limit
  in the Worker, because anyone can POST fake scores to a public endpoint.
  Full anti-cheat (signed run tokens) is possible later; a casual leaderboard
  normally accepts validation + rate limiting.

## Setup (Kaumina, one time)
1. Cloudflare dashboard -> Workers & Pages -> D1 -> create `beach-defense-scores`.
2. Put its database_id into worker/wrangler.toml.
3. `cd leaderboard/worker && npx wrangler d1 migrations apply beach-defense-scores --remote`
   (migration file is in ../migrations — or run the SQL in the D1 console).
4. `npx wrangler deploy` -> note the https://beach-defense-leaderboard.<subdomain>.workers.dev URL.
5. Give Cody that URL; game client then GETs /api/leaderboard and POSTs /api/scores.

## Client calls (to wire into game after Worker is live)
GET  {WORKER}/api/leaderboard
POST {WORKER}/api/scores  {"name":"...","score":1234,"wave":5,"mode":"hard"}
