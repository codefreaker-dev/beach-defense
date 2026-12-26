# Beach Defense

A browser bunker-defense game. You are the fixed gunner in a concrete-block bunker with full 360° traverse; enemies advance from the land side in escalating waves — infantry, APCs, tanks, helicopters, jets and paratroopers. Shoot parachute ammo crates to resupply.

**Play (production):** https://beach-defense.pages.dev
**Test build:** https://feature-leaderboard-d1-test.beach-defense-test.pages.dev

Part of [retroaigames](https://github.com/retroaigames) — recreating classic games as browser-playable versions. Original art/code/assets; gameplay inspired by classic fixed-bunker defense shooters. No build step: single `index.html` + GLB/texture assets.

## Controls

- Enter a name before starting (optional — continue as Guest), shown in the left HUD
- Click the scene to capture the mouse and aim (first click only aims, it won't fire)
- Hold click or Space to fire; hold `Shift` to aim down sights
- `1`–`4` or right-click switch weapons: machine gun, 75mm cannon, AA Vulcan, lock-on missiles
- `A` / `D` rotate, `Esc` releases the mouse, `M` cycles difficulty (Easy / Moderate / Hard)
- Radar: click, mouse-wheel, `R`, `+`/`-` keys, or the −/+ buttons to zoom
- EXIT button ends the run and shows the leaderboard; DEFEND AGAIN restarts
- Touch controls work on phones

## Leaderboard

Scores are stored in Cloudflare D1 via a Cloudflare Worker API (`leaderboard/`) — the browser never talks to the database directly. Scores are session-only: a new browser session starts a fresh leaderboard. A weekly Worker cron deletes scores from sessions inactive for 6+ months.

- Worker: https://beach-defense-leaderboard.beach-defense.workers.dev
- Setup/deploy: see `leaderboard/README.md`

## Development workflow

- `main` = production (Cloudflare Pages project `beach-defense`). Never push directly to `main` — branch, PR, review, merge.
- Pushes to `feature/**` / `fix/**` branches auto-deploy a test build to Cloudflare Pages (`beach-defense-test`) via `.github/workflows/deploy-test.yml`; CI syntax-checks game + Worker on every PR/push.
- Production release is manual: run `.github/workflows/release-prod.yml` and approve the `production` environment.
- The on-screen version badge (bottom-right) identifies the running build.

## Asset credits

- Soldier model (`assets/soldier.glb`): "SWAT" by [Quaternius](https://quaternius.com/), via [Poly Pizza](https://poly.pizza/m/Btfn3G5Xv4) — licensed [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
- Vehicle models (`assets/tank.glb`, `assets/apc.glb`, `assets/heli.glb`, `assets/jet.glb`): [Mint](https://mint.gg/free-3d-tank-models) CC0 1.0 library.
- Gun models (`assets/rifle.glb`, `assets/grenade-launcher.glb`, `assets/rocket-launcher.glb`): Quaternius Ultimate Guns Pack via [Poly Pizza](https://poly.pizza), CC0 1.0.
- Nature models (`assets/palm.glb`, `assets/rock.glb`, `assets/grass.glb`, `assets/crate.glb`): Quaternius via [Poly Pizza](https://poly.pizza), CC0 1.0.
- Ground/rock PBR textures (`assets/tex/`): [Poly Haven](https://polyhaven.com) coast_sand_01 + aerial_rocks_02, CC0.
