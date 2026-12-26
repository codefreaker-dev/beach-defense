# Code Review — Beach Defense (2026-12-26, v2.7.2-test)

Scope: `index.html` (1.33 MB, ~3,570 lines game code + inlined three.js bundle),
`leaderboard/worker/src/index.js`, GitHub workflows. Static review + asset audit;
no runtime profiling (needs playtest device).

## Performance

### High
1. **Asset weight ~15 MB** in `assets/`. Biggest: apc.glb 2.1 MB, heli 2.0, jet 1.6,
   soldier 1.6, tank 1.4, **seagull.glb 1.36 MB now unused** (ground gulls removed
   v2.7.2 — delete file). PBR textures ~4 MB total (1K JPGs). First load on mobile
   data is slow; no loading progress UI per asset. Fix: delete seagull, compress
   GLBs (Draco/meshopt) or downscale textures to 512 for normal maps, add
   `<link rel=preload>` for soldier/tank.
2. **Bloom composer always on** (UnrealBloomPass full-screen) + antialias + pixel
   ratio up to 1.75. On low-end GPUs this is the main frame cost. Fix: quality
   setting / auto-drop pixel ratio to 1.25 and disable bloom if FPS < 45.
3. **2048×2048 shadow map** with many casters (scatter, vehicles, soldiers).
   Fix: 1024 on small screens; limit shadow camera bounds (already fixed scene).

### Medium
4. Per-frame allocations: 51 `new THREE.Vector3` sites, several in hot paths
   (muzzle smoke/casings clone camera position every shot, enemy steering).
   GC hitches on mobile. Fix: reuse temp vectors in `updateEnemies`, `fireWeapon`.
5. Enemy GLB clones share geometry (good) but each soldier clone gets its own
   `AnimationMixer` + material clones for camo tint — fine at alive cap ≤13.
6. Particles capped at 220 with pool (good); `splice` in update loop is O(n)
   but n small.
7. Radar redraws 336×336 canvas every frame even when unchanged. Fix: redraw at
   15 Hz or only when enemies move materially.
8. Nature scatter positions random per load → obstacles differ each session;
   also 90 grass GLB clones = 90 draw calls. Fix: InstancedMesh for grass/rocks,
   or seed the scatter RNG for consistent layout.

### Low
9. `index.html` inlines three.js as 1.15 MB base64 (+33% size vs raw JS).
   Splitting to a cached `three.js` file would speed repeat loads.
10. No `powerPreference: "high-performance"` on renderer.

## Stability / bugs

### High
1. **No global error handler.** A single runtime error freezes the game loop
   silently (happened v2.0.0). Fix: `window.onerror` overlay with version +
   "reload" button; wrap `animate()` body in try/catch that logs and continues.
2. **Asset load failures are silent** — procedural fallback exists for vehicles/
   soldier/guns (good), but nature scatter/textures failing leaves holes with no
   message. Acceptable, but log to console with asset name.
3. **Leaderboard fetch has no timeout** — hung Worker request leaves
   "Loading…" forever. Fix: `AbortController` 6 s timeout on both fetches.

### Medium
4. dt clamped to 0.05 s (good — tab-switch safe). Pointer-lock loss mid-game
   pauses aim but enemies keep advancing; consider auto-pause on lock loss.
5. `localStorage`/`sessionStorage` wrapped in try/catch in most places — verify
   all (private-mode Safari throws on setItem in some versions).
6. Enemy steering: tangent avoidance can still pin a vehicle between two close
   obstacles (no stuck detection). Fix: if speed < 0.1 for >2 s while alive,
   nudge heading / teleport-clear.
7. Ammo drops clamped to land sector (fixed v2.0.2); drops can still land
   inside obstacle radius — unreachable visually. Minor.
8. Soldier rifle is root-attached (v2.7.1) — during Death animation the rifle
   stays floating at shoulder height instead of falling with the body.
9. Version badge is manual — easy to forget bump; CI could check badge changed
   when index.html changes.

### Low
10. `.DS_Store`/patch files reappear from local clone commits; `.gitignore`
    covers them. Unused `assets/seagull.glb` (above). Dead code: procedural
    bird wings still used (flying birds) — fine.

## Security

### Leaderboard Worker — overall sound design
- Browser never holds D1 credentials; Worker holds binding. ✅
- Prepared statements with bound parameters everywhere — no SQL injection. ✅
- Input validation: name ≤24, score 0–10,000,000, wave 1–999 integer,
  mode allowlist, session ≤64. ✅
- CORS allowlist (prod origin, localhost, test Pages subdomain regex anchored
  with `^…$`). ✅ Note: CORS is not authentication — curl can POST freely.
- Name rendered with `<>&"` stripped before `innerHTML`; score coerced
  `Number()`. Wave/mode inserted raw into innerHTML — safe today because the
  Worker validates wave integer + mode allowlist, but escape them anyway
  (defense in depth if DB is ever written by another path).

### Gaps before public production
1. **No rate limiting / anti-cheat.** Anyone can POST fake max scores or flood
   inserts (D1 write cost, leaderboard spam). Session-only scores limit blast
   radius. Fix before prod: Cloudflare Turnstile verify (TODO already in code),
   per-IP rate limit (WAF rule or KV counter), plausibility check
   (score vs wave/time).
2. **No request body size limit** — `request.json()` on huge payload; Workers
   platform caps apply, but add explicit content-length check.
3. **Session id is client-generated** — anyone can read/write another session's
   board if they guess/see the id (random+timestamp, ~unguessable; acceptable
   for session scores, not for accounts).
4. GitHub: workflow secrets are repo-level; `deploy-test` runs on any
   `feature/**` push with Cloudflare token — a compromised branch could exfiltrate
   via workflow edit. Mitigate: environment protection rules on `test`, token
   scoped to Pages Edit only (verify scope), pin actions to SHAs.
5. `release-prod` approval via `production` environment — confirm required
   reviewer is set (one-time setup, unconfirmed).
6. No CSP headers on GitHub Pages (can't set) / Pages test (can via `_headers`
   file). Add `_headers` with CSP + `X-Content-Type-Options` for test; prod
   inherits GitHub Pages defaults.
7. Player name is free text stored in D1 — no profanity filter; fine for
   session boards, revisit if global board returns. Privacy: name+score only,
   no PII; 6-month cron deletion in place. ✅

## Recommended fix order
1. Delete seagull.glb; add fetch timeouts; window.onerror overlay.
2. Auto quality scaling (pixel ratio/bloom/shadow) by FPS.
3. Turnstile + rate limit before merging leaderboard to prod.
4. Temp-vector reuse in hot paths; radar 15 Hz.
5. Instanced grass/rocks; seeded scatter; Draco-compress GLBs.
