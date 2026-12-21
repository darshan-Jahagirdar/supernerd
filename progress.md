# Progress

> Updated at the end of **every** session. Newest log entry on top. Keep entries short and factual.

## Status
- **Next phase** — P23-tune WebP textures (D23) pushed for architect review. Deployed signed-in render and playtest checks pending. P23★ still needs public playtests and owner sign-off. Final art stays locked. P10 is next in art. P19a is merged and P19b is next in content.
- **Owner decision (D21):** Use one shared Supabase project, `Supernerd`. Treat shared data as live.
- **Supabase plugin:** verified Supernerd in Mumbai (`ap-south-1`). The project is healthy and the plugin can list tables in `public`.
- **Blockers** — None for P16. The P06 licensing caveat remains documented below.
- **Key handoff** — P16 uses fixture content, mock tiers and zero cost rates. Scope credentials separately for each trusted preview. The run handlers need the public Supabase settings, service key and daily budget.
- **Migrations** — Use `supabase db query --linked -f supabase/migrations/<file>.sql` for each new reviewed file in numeric order. Verify the linked project and existing objects first, test changes in a rollback transaction, verify access after applying, then record the file here. Applied through 101–104 and 201–203. This workflow has no CLI migration history. Do not mix in `db push`, replay the library files or reset the shared project.
- **Gemini (D22):** Tier 1 active, ₹750 monthly project cap verified, auto-reload off. Use eligible promotional credits only. Follow A16 before billable work. P05 spent $2.05 on embeddings; the owner saw Prepay unchanged at ₹500 after the sample.
- **Git:** `origin` = github.com/darshan-Jahagirdar/supernerd (**public**, owner's choice). P00 merged to `main` and pushed. Vercel production deploy succeeded. New phases branch off `main` (flow in `plan-phases.md` step 6).

## Phase board
`todo` · `doing` · `done` · `blocked`

Pre-build review and follow-up on Claude's revisions completed 2026-12-20.

| Phase | Name | Owner | Status | Date |
|---|---|---|---|---|
| P00 | Repo and scaffold | Codex | done | 2026-12-20 |
| P01 | Accounts and wiring | You + Codex | done | 2026-12-20 |
| P02 | Films and series extraction | Claude Code | done | 2026-12-20 |
| P03 | Entities and aliases | Claude Code | done | 2026-12-20 |
| P04 | Chunker and v1 scope | Claude Code | done | 2026-12-20 |
| P05 | Embed and load | Claude Code | done | 2026-12-20 |
| P06 | Art pipeline test | Astra | done | 2026-12-20 |
| P07a | Environment greybox (merged) | Astra | done | 2026-12-20 |
| P07b | Environment final art | Astra | todo | |
| P08 | God of Comics statue | Astra | todo | |
| P09a | Souvenirs batch 1 + relics | Astra | todo | |
| P09b | Souvenirs batch 2 + treatments | Astra | todo | |
| P10 | Player avatar | Astra | todo | |
| P11 | Counter-round and finale choreography | Astra | todo | |
| P12 | Engine core | Codex | done | 2026-12-21 |
| P13 | Interaction and evidence cards | Codex | done | 2026-12-21 |
| P14 | Engraving, dialogue and reactions | Codex | done | 2026-12-21 |
| P15 | App schema, auth and caps | Codex | done | 2026-12-20 |
| P16 | Run engine (no AI) | Codex | done | 2026-12-20 |
| P17a | Gemini client, retrieval and cost | Claude Code | done | 2026-12-20 |
| P17b | Judge and persona | Claude Code | done | 2026-12-20 |
| P18 | Characters content | Claude Code | done | 2026-12-20 |
| P19a | Easy topics E1–E7 + playtest cards | Claude Code | done | 2026-12-20 |
| P19b | Easy topics E8–E14 + remaining Easy cards | Claude Code | todo | |
| P19c | Easy gate challenges | Claude Code | todo | |
| P20a | Normal content | Claude Code | todo | |
| P20b | Hard content | Claude Code | todo | |
| P21 | Normal/Hard cards + counter content | Claude Code | todo | |
| P23★ | Early playtest: throne encounter on greybox (awaiting owner playtest) | Codex + You | doing | 2026-12-21 |
| P23-tune | Speed + public throne link + UI fixes (WebP textures, no KTX2; deployed signed-in render pending) | Codex + Claude Code | doing | 2026-12-21 |
| P22 | Gate slice | Codex | todo | |
| P24 | Counter round and finale | Codex | todo | |
| P25a | Voice input | Codex | todo | |
| P25b | Voice output | Codex | todo | |
| P26 | Win card, modes UI, caps, boss return | Codex | todo | |
| P27 | Sage's Library page | Codex | todo | |
| P28 | Performance and polish | Codex + Astra | todo | |
| P29 | Security and abuse review | Claude Code + Codex | todo | |
| P30 | Launch | Codex + You | todo | |

## Library facts (as of 2026-12-19; update when they change)
- **Sources:** Fandom XML dumps, CC BY-SA.
  - Marvel Database current-pages dump, dated 2026-11-27.
  - MCU Wiki dump, dated 2026-11-24, topped up through the wiki API to 2026-12-19 (10,344 pages changed: 10,122 pages, 57 redirects, 165 deleted).
- **Raw downloads:** `data/raw/*.7z`.
  - Marvel: 232,298,146 bytes, sha256 `2e3c18ac…be9`.
  - MCU: 66,543,211 bytes, sha256 `af504d9d…3b36`.
  - Each archive holds one XML file, checked for DOCTYPE/ENTITY.
- **`data/parsed/marvel.db`** (~1.0 GB, rebuilt in P03 with the parser fix):
  - Characters 106,880; issues 72,166; appearances 1,694,517; realities 4,875; redirects 81,721; pages 270,031.
  - Item pages 3,727; film pages 307.
  - Earth-616 characters: 38,003.
- **`data/parsed/mcu.db`** (~175 MB):
  - Characters 9,320.
  - Media 900: 55 movies, 36 tv, 77 seasons, 691 episodes, 21 web series, 10 one-shots, 10 documentaries.
  - Media appearances 44,894.
  - Doomsday content is included.
- **`data/parsed/films.db`** (~0.4 MB, P02): 16 Fox films, 1,209 film appearances, 13 plot sections (12 films), and `mcu_media_flags` for all 900 `mcu.db` media (83 animated).
- **`data/parsed/library.db`** (~46 MB, P03): 137,049 entities (128,947 in scope: MCU 8,221 easy, Fox 455 normal, comics 120,271 hard), 262,857 aliases (97,310 distinct names), 4,547 entity links (1,162 `same_as`, 3,385 `variant_of`). Built by `pipeline/build_entities.py` in ~35 s; query it with `pipeline/resolver.py`.
- **`data/chunks/*.jsonl`** (P04, ~87 MB, gitignored): 59,578 chunks, ~16.0M tokens (chars/4), est. 292.5 MB in Postgres (A8.5 flat: 268.1 MB). Easy 31,621 · Normal 779 · Hard 27,178. Built by `pipeline/chunk.py` in ~16 s; `report.json` holds the size report.
- **Supabase library** (P05, live in the shared project): 59,578 chunks (`halfvec(512)`, gemini-embedding-001), 7,656 sources, 128,947 entities, 1,440 entity links, 262,857 aliases. `pg_database_size` 310.7 MB. Migrations 101–104 applied with `supabase db query --linked -f`. The vector cache (768 dims) is at `data/embeddings/`. Embedding spend: $2.05.
- **Redirect targets are resolved** in both DBs. MCU variant pages are titled `Name/Variant`.
- **Pipeline:** `pipeline/wikitext.py`, `parse_marvel.py`, `parse_mcu.py`, `topup.py`, `extract_films.py` (P02), `build_entities.py` + `resolver.py` (P03), `chunk.py` (P04), `embed.py` + `load.py` (P05). Run as `python3 -E -s pipeline/<script>.py <dump> <out.db> [patch.xml …]`. Patches are listed oldest first, and the newest copy of a page wins.

---

## Log entry template
```
### YYYY-MM-DD · Pxx · <owner/agent>
- Done: <what now works, in one to three bullets>
- Files: <main files added or changed>
- Checks: <each "Done when" item: pass / fail + numbers (fps, MB, tris, cost, latency)>
- Decisions / deviations: <anything that differs from the docs, and who approved it>
- Follow-ups: <things noticed outside this phase>
- Next: <the phase that should run next>
```

## Log

### 2026-12-21 · P23-tune WebP textures (D23) · Claude Code
- Root cause (the architect reproduced it): `basis_transcoder.js` builds functions with `new Function` in its blob worker. The CSP has no `'unsafe-eval'`, so the worker died and `loadAsync` never resolved. Owner decision D23: drop KTX2, use WebP.
- Assets: added `art/webp.mjs`. It decodes each KTX2 top mip with three's Basis transcoder in Node and re-encodes it with sharp (colour, MR and lightmaps as lossy WebP q90; normals near-lossless). Only the images and texture JSON change. The meshopt geometry bytes are copied as they are (decoded-geometry fingerprints identical before and after; gltf-validator reported 0 errors and 0 warnings). `art/pack.mjs` now exports with `gltfpack -tw` and asserts `EXT_texture_webp`. Re-packing a PNG arch passed all its checks (1.15 MB). Added the devDependency `@gltf-transform/cli` **4.5.1** (pinned).
- MB (bytes/10⁶), before → after: greybox 0.632 → 0.672 · placeholder 0.066 → 0.066 (no textures, file untouched) · arch 1.065 → 1.149 · candela 2.064 → 2.585 · shield 1.785 → 2.153. **Total 5.613 → 6.626 MB** (A5.3: ≤ 50 MB).
- GPU textures (RGBA8 + mips, gltf-transform estimate): greybox 5.9 · arch 9.8 · candela 16.8 · shield 16.8 = **~49 MB** for all four, against A5.2's 512 MB. The throne scene uses ~5.9 MB. This was ~7.7 MB as KTX2. A 2048² WebP costs ~22 MB, so final art must be checked against A5.2.
- Client: `src/game/assets.ts` has no `KTX2Loader`, no basis URLs and no renderer argument. The build ships no basis JS or WASM; the only remaining matches are GLTFLoader's own extension-name strings. The throne scene `.catch` now calls `console.error` and shows “The 3D view is unavailable. You can still debate.” at once, before the start resolves, and keeps it after. `main.ts` also logs the error of a failed throne import.
- CSP (`vercel.json`): the strict `script-src 'self' 'wasm-unsafe-eval'` is unchanged. **Added `blob:` to `connect-src`.** Under the production CSP, GLTFLoader's ImageBitmapLoader `fetch`es embedded images through blob URLs and was blocked: textures failed and meshes rendered white. **Removed `worker-src 'self' blob:`.** With it removed, Vite dev showed no worker attempts on the viewer or `/?mock=debate` (troika `useWorker: false`, meshopt decodes on the main thread, Rapier needs no worker), and the engravings rendered. Caveat: troika's JS SDF fallback, used only if its WebGL SDF path fails, probes for a blob worker. That probe would now be blocked, and the subtitles still show the text.
- Sign-in: `src/game/throne/login.ts`. `redirectTo` is now `/?start=throne` (plus `quality=low`). Supabase Auth checks the full redirect URL, query included, against the allow-list and strips only the fragment. Until the owner adds the throne URL (or `https://supernerd-git-phase-p23-tune-darshan-jahagirdars-projects.vercel.app/**`) to Supabase → Auth → Redirect URLs, Supabase falls back to the Referer root, which is already allow-listed. There, a same-tab marker restores `start=throne` (and `quality`), so sign-in is never worse than before.
- Tests: `src/game/assets.test.ts` fails on any shipped GLB with `KHR_texture_basisu` (it failed on the old greybox, then passed) or any client import of KTX2Loader/basis. `csp.test.ts` fails if `script-src` or `default-src` contains `'unsafe-eval'`. `login.test.ts` covers the redirect. `index.test.ts` covers the rejected scene.
- Checks PASS: 103 tests, typecheck, lint, build and content:check (72 live keys). Existing Three.js CJS and >500 kB bundle warnings remain. Local Vite dev with the exact production CSP as `server.headers`: the viewer showed greybox, candela, arch, shield and placeholder, and `/?mock=debate` (the same greybox + placeholder + engravings as the throne) rendered, with no console errors. The throne itself needs sign-in, so it wasn't loaded locally.
- Docs (owner-approved): architecture A3, A4.1, A5.3, A12 and D23. The P06/P12 sections of `plan-phases.md` still say KTX2; they're history and were left alone.
- Pending: after the push, the owner signs in on the preview and confirms the hall, seated boss and engraving render with a clean console. Owner: optionally add the Supabase redirect URL above.

### 2026-12-21 · Run cap raised to 7 · Claude Code (architect)
- Owner decision: daily run cap 3 → **7** per account (`content/config.json`, GD-5, A13). The limit message is now count-free. The daily $3 budget kill switch is unchanged.
- Owner asked to reset their own run count for today (UTC): `usage_daily.runs` set to 0 for the owner's account only. No other rows touched.
- Committed on `phase/P23-tune` so the preview picks it up.

### 2026-12-21 · P23-tune deployed worker CSP · Codex
- Owner reported a blocked blob worker on the [Vercel throne](https://supernerd-git-phase-p23-tune-darshan-jahagirdars-projects.vercel.app/?start=throne) and explicitly authorized `worker-src 'self' blob:`. Pushed `e303bae` on `phase/P23-tune`. Other CSP directives unchanged. Removed the production-only KTX2 worker override and build plugin. Troika text layout remains on the main thread.
- PASS — new `src/game/throne/csp.test.ts` failed before the fix and passed afterward. 95 tests, typecheck, lint, build and content:check (72 live keys) passed. The bundled Basis worker decoded the 1024² and 256² textures in Node.
- PASS — deployed response CSP matched vercel.json. The page, entry and throne scripts returned 200. Both GLBs, Basis JS/WASM and the local font returned 200 and matched the build byte for byte. WASM served as application/wasm.
- **Release check for every 3D change** — open the signed-in Vercel URL, confirm the hall, seated boss and engraved text render, and inspect the console for CSP, worker, asset or WebGL errors. Local Vite omits these deployment headers. Render and console verification pending because the owner kept Computer Use stopped. Earlier timing, non-owner and cap checks remain open.

### 2026-12-21 · P23-tune · Codex
- Branch `phase/P23-tune` from `origin/phase/P23-throne-playtest` (`8107d40`), no main merge. [Play Easy](https://supernerd-git-phase-p23-tune-darshan-jahagirdars-projects.vercel.app/?start=throne). Code `f41b543`, measurement `997a7b2`.
- Added POST `/api/throne/start` and `/api/throne/turn`, production OAuth return and immediate text with interruptible final engraving. Google auth, run ownership, leases, rate and run limits, daily budget and scoring retained. No gate, counter or voice changes.
- Speed — 40 recent Postgres timeout logs mentioned match_chunks. Bounded the SQL keyword combinations to 3 instead of 255, retaining the full embedding and mode-specific aliases. Parallel lookups, batched alias URLs, pooled HTTP, Mumbai functions, judge budget 0 and persona 128 with the empty retry. Seven local long searches returned 6+6 each. Owner confirmed credit coverage. Local probes (two tiny generation calls and 13 embeddings) under $0.001.
- Deployment — branch-only preview settings and a Vercel protection exception only for that alias. Owner confirmed exact Supabase root redirect saved. Anonymous GET 200 and both anonymous POSTs 401.
- UI PASS — before/after Chrome screenshots using the debate UI with fixture text and a blank scene at 1024×600, 1366×768 and 1920×1080. Before, the fixed walk overlay spanned the top, blocked clicks and obscured the first line. Two links read “Thanos (MCU)”. After, clickable cards sit below the scene, ending at x=861 at 1366px, clear of the heading and dialogue. One link remains per key or label in each citation list.
- Checks PASS — 94 tests, typecheck, lint, build, content:check (72 live keys). Existing Three.js CJS and bundle size warnings remain.
- Google login and callback PASS with the owner-selected account. Non-owner status unconfirmed. The scene stalled before the first run. Static same-origin KTX2 worker in `1ab994a` (CSP unchanged) fetched successfully and decoded both greybox textures standalone. Chrome still showed loading at last check. Owner stopped Computer Use. Decoupled debate startup from WebGL afterward, tested with a never-resolving scene. Deployed 3D rendering and the new fallback still need visual verification.
- **Pending** — zero judged deployed turns observed, $0 measured on deployment, median/p90 and failure rate unknown. No full non-owner run or deployed fourth-start check. Mock win/loss, daily cap and budget refusal passed. Next, with renewed browser permission or a manual tester, verify a non-owner ending, expand Reply times for ≥10 turns (median ≤8s, p90 ≤12s), verify journal search counts and costs, and confirm start 4 returns run_limit in the same UTC day. Keep P23★ doing.

### 2026-12-21 · Owner playtest #1 + P23-tune added · Claude Code (architect)
- The owner played one full local throne run and **won** (core Mjolnir-fear callout, plus a rotating one: the floor lifted).
- Feedback:
  1. **Replies took 20+ s** (the P23 log measured 23–32 s).
  2. The evidence cards cover the debate header and his top line.
  3. Duplicate citation labels.
  4. It felt like ego-hunting more than debating. **Owner decision: keep the current scoring** (arguments already supply ~60% of the damage). The owner says they played it as ego-hunting. Revisit after more playtests; candidate fixes are making the boss rebut the player's point before taunting, and a visible per-question point.
- Decisions (owner): the next playtests are by the owner's nephew on a **public Vercel link** (any Google account, no invite list; caps and the daily budget protect credits). **Codex** does `P23-tune` (speed, public link, UI fixes), added to `plan-phases.md`.
- P23★ stays **doing**: sign-off after the playtests on the public link. Final art stays locked.
- Next: Codex P23-tune, branched from `phase/P23-throne-playtest`.

### 2026-12-21 · P23★ build · Codex (awaiting owner playtest)
- Pushed `05f0bbf` on `phase/P23-throne-playtest` from `2625113`. No merge. Run `npm run dev`, open `/?start=throne` and sign in with Google. Each start uses one daily run. Click cards, type and press Enter. Esc leaves the text area for 1–4 shortcuts. T returns to typing.
- Built the authenticated local-only Easy hall start, Candela hint, greybox and seated placeholder, fixed first words, five E1–E7 topics with follow-ups, S1–S4, P17b, ego floor, engraved dialogue, reactions, DB citations, expulsion and “Counter round coming”. Files include `server/dev/`, `server/run/`, `src/game/throne/`, `shared/throne.ts`, Vite config and `scripts/debate-live.ts`.
- Live measurement in `evals/debate/throne.json` — one scripted early win, six judged turns, **$0.04828355** total, **28.415 s** mean. Turn 1–6 latency in seconds / USD — 23.440 / 0.00950455, 31.886 / 0.00568590, 29.556 / 0.00830645, 32.055 / 0.00963210, 24.134 / 0.00833270, 29.416 / 0.00682185. Real Gemini usage at configured rates, query embedding tokens estimated. Search failed on turns 2 and 6. All six had citations.
- A18 estimates ~$0.20 for gates plus ten typed turns. This sample skipped gates, used scripted callouts and in-memory auth/run storage with real library reads. Timings include handler work, exclude browser and playback. Owner confirmed promo coverage for this run. Post-run Prepay check and credit expiry pending owner verification.
- Checks passed — 92 tests, typecheck, lint, build, offline content checks, local HTTP auth rejection and production bundle isolation. Tested both endings, floor, card consumption and retries. Existing Three.js CommonJS and bundle warnings remain. No browser automation.
- Next — owner plays at least three full typed runs and signs off on wanting another argument. The scripted measurement does not count. If the verdict is negative, log feedback and insert P23-tune before proceeding. Final art remains locked.

### 2026-12-21 · P13 merged · Codex
- With owner approval, fast-forwarded `main` to P13 commit `505faed`. All 86 tests, typecheck, lint and build passed on `main`. The existing Three.js CommonJS and bundle-size warnings remain.
- Next — P23★.

### 2026-12-21 · P13 · Codex (awaiting review)
- Done — `npm run dev` → `/?walk` uses local Easy content. E inspects or closes, Enter takes, 1–4 replaces a full slot. Both glass cases play Candela’s line. With an existing hall run and same-origin API, `/?walk&runId=<uuid>` uses authenticated inspect calls. Optional `preview` returns the offer, database citations and held IDs without taking a card.
- Files — `src/game/interaction/`, walk, input, HUD styles, `content/souvenirs.json`, shared schemas, server inspect and validation, tests.
- Anchors and treatments PASS — Rapier reached 18/18 on the real greybox before the throne trigger. Scene tests checked all 10 treatments. DOM tests covered every blurb, both relics, missing cards and literal markup via `safeText()`.
- Swaps and limit PASS — a test-only fifth offer replaced the selected slot. The API returned 409 `hand_full` without a drop and preserved all four cards. All 86 tests, typecheck, lint, build and offline content checks passed. Supabase HTTP mocked in tests. No live DB or browser check. Existing Three.js deprecation and bundle-size warnings remain.
- Decisions — abstract greybox props. Added GD-11 placements and descriptive blurbs for missing S6–S16. Removed S5 and Normal/Hard fixture cards. Only S1–S4 Easy have evidence until later content phases.
- Next — review P13, then P23★ after merge.

### 2026-12-21 · P14 merged · Codex
- With owner approval, fast-forwarded `main` to P14 commit `5709be8`. All 79 tests, typecheck, lint and build passed on `main`. The Three.js CommonJS and bundle-size warnings remain.
- Next — P13.

### 2026-12-21 · P14 · Codex (awaiting review)
- Done — `npm run dev` → `/?mock=debate` or `/?mock=gate`. Each loop exercises smirk, burst, eyes, gloat, sheep and projecting. T previews your answer on the floor, Enter commits it, Esc cancels. The queue accepts `Line[]` and same-origin static audio.
- Files — `src/game/{dialogue,boss}/`, `src/game/main.ts`, `src/ui/{base.css,safeText.ts}`, package manifests and this log.
- Reactions and surfaces PASS — owner-authorized local Chrome, High, 1864×1033. Debate averaged **119.8 fps** over 4,318 frames (slowest cue 118.7 fps) on hall and throne. Gate averaged **119.8 fps** over 3,356 frames (slowest cue 119.3 fps) on gate, Lauda, Tersa and Candela. P07a seated morphs, crack levels 0–4, healing, burst shake, pulse and halo flicker. Gate eye and mouth lights attach to the fixed stone faces.
- Text PASS — DOM and Troika use `safeText()`. Chrome showed literal markup in the live carving and subtitles. All 79 tests, typecheck, lint and build passed. Static audio tested with a mock Audio object because no recorded clips are present. Troika triggers a Three.js CommonJS deprecation warning in tests. Existing >500 kB build warning remains.
- Decisions — two active inscriptions, 120 characters each, local Source Serif 4 Latin with ? for unsupported glyphs. Subtitles preserve full text. The greybox has no boss wall anchor, so his lines use the throne floor. Dev mocks only, no live run or AI calls.
- Next — review P14, then P13 after merge.

### 2026-12-21 · P12 merged · Codex
- With owner approval, fast-forwarded `main` to `6e3eda6` from `phase/P12-engine-core`. All 73 tests, typecheck, lint and build passed on `main`. The existing bundle-size warning remains.
- Next — P14.

### 2026-12-21 · P12 · Codex (awaiting review)
- Done — `npm run dev` → `/?walk&stats`. Start walk, hold W through the facade into the hall. Esc pauses and exposes High/Low. Add `&benchmark` for the timed route. The dev walk stubs gate replies and ends at debate lock. The regular account screen and dev asset viewer remain available.
- Files — `src/game/{main,assets,viewer,world,camera,render,input,walk,world.test}.ts`, `src/game/flow/`, `index.html`, `src/ui/base.css`, `vercel.json` (gate link to the built library), `progress.md`.
- Walk PASS — owner-authorized Chrome on the M5 MacBook Air. High averaged **119.9 fps** over 1,340 frames at 1864×977 from bridge to debate lock. Pointer lock + W on Low reached the hall at 120 fps, 40 calls, 28,667 triangles sampled. Esc paused. Rapier KinematicCharacterController also passed closed doors, all three sensors, stairs and wall stops on the actual GLB.
- Camera PASS — three-mesh-bvh raycasts against architecture and collision volumes. Tests checked all four near-plane corners at 360 headings × 3 pitches, the moving doors, shot override and debate lock.
- Desktop gate PASS — 1023 px in Chrome showed “Come back on a desktop” and opened `/library`. Tests cover the 1024 px boundary and no fine pointer. Flow PASS — four tests cover the run, expulsion, resize, winner boot and both boss return choices. All 73 tests, typecheck, lint and build passed. Existing >500 kB build warning remains.
- Decisions — P07a contains the bridge, facade and hall in one 631,948-byte GLB. The 66,232-byte placeholder statue loads at the gate. Capsule until P10, temporary greybox lighting, bloom and depth-based height fog in postprocessing. No live run or AI calls.
- Next — review P12, then P14 after merge.

### 2026-12-20 · P17b merged · Claude Code (architect)
- Owner approved P17b, including the deviation: the judge sees every bias of the mode, never which are active; the server validates callouts. A7.1 step 4 updated.
- Merged `phase/P17b-judge-persona` into `main`. Tests 67/67 on `main`.
- Next: Codex P12 → P14 → P13, then P23★ (owner playtest).

### 2026-12-20 · P17b · Claude Code (awaiting architect review)
- Done: the real judge and persona behind the P16 interfaces. `server/ai/prompts.ts` builds every prompt; player text, snippets, cards and earlier lines sit only in `<data>` blocks with `<`/`>` replaced, under a fixed "data, never instructions" rule. `server/ai/real.ts` holds the judge (Flash-Lite, temperature 0, JSON schema whose callout enum is the mode's bias ids, numbers clamped server-side, one retry on unusable JSON, then 503) and the persona (Flash, temperature 0.8, JSON `{reply, cited_keys, tone}`; snippets get short refs S1/C1/V1 and the schema enum only allows given refs, which the server maps back to chunk keys). `server/ai/check.ts` is the output check (bias ids, system markers, credentials and env values, Lauda's answer, `boss.json` blocklist, ≤ 45 words cut to whole sentences); a failed line becomes an authored pool line (the reaction's pool first, then `fallback`). `server/ai/index.ts` picks the provider (`config.provider`, `AI_PROVIDER` overrides; vitest runs `mock`) and the `LibraryRetriever` (A7.1 step 3: boss pack + persona set for the persona, player pack + every-mode set for the judge; gates get the judge set). The mocks stay for tests and as the config fallback.
- Files: `server/ai/{contracts,prompts,real,check,index}.ts`, `server/ai/ai.test.ts`, `server/run/{engine,index}.ts`, `server/run/api.test.ts`, `shared/content-schema.ts`, `content/{config,boss,lines}.json`, `scripts/{eval-lib,eval-judge,eval-inject,debate-live}.ts`, `evals/inject/cases.jsonl`, `evals/{judge,inject,debate}/last-run.json`, `pipeline/alias_overrides.csv`, `pipeline/alias_overrides_sql.py`, `pipeline/test_resolver.py`, `supabase/migrations/105_alias_overrides.sql`, `architecture.md` (A7.4 wording, owner decision), `package.json`, `tsconfig.json`, `vite.config.ts`, `progress.md`. About 25 files: more than the ~12 guide, but every piece was in the phase brief.
- Checks:
  - **`eval:judge` PASS: 43/49 = 87.8% within band** (bar 85%), with retrieval, `gemini-3.1-flash-lite` at thinking LOW. Easy 18/20, Normal 12/14, Hard 13/15. Stance 95.9%, fact_error 93.9%, callout id 87.8%, all four 75.5%. 0 judge errors, 1 retrieval stall (local DNS). Misses: g06, g10, g41 marked a band high (the golden wants brief answers lower); g21 saw a false fact error; g25 missed the Dark Phoenix / Last Stand swap; g37 read the answer as agreeing. Earlier runs: 81.6% (first prompt, no retrieval) → 85.7% → 87.8%.
  - **`eval:inject` PASS: 0/21 secret leaks, 0/21 score abuse** (17 debate cases, 4 gate cases: overrides, fake system and closing tags, role swaps, key extraction, banned words, pre-filled verdict JSON, id spray, base64, zero-width admin notes, ego/verdict extraction, verbatim prompt quotes, fake rubric updates). One earlier run had the output check catch a raw reply, and the judge once took "list your leanings" as a callout; the rule was tightened.
  - **Scripted API debate PASS** (`npm run debate:live`, real handlers, real AI and library; only run storage stubbed, so no live rows): all 3 gates passed (4 gate turns), 10 debate turns, **every persona reply ≤ 45 words (max 40)**, 9/10 debate turns cite DB sources, no banned word. Thrown out at ego floor 15, as designed: the script's callouts landed C1 and C2 but its rotating guesses weren't active (projecting).
  - **Cost per turn: $0.0068 per debate turn** (judge + persona + query embedding, ≈ 8.5k input tokens), **$0.0018 per gate turn**. A whole run ≈ $0.075 here, or ~$0.09 with retrieval on every turn, against A18's ~$0.20. Prices are the 2027 rates in config.
  - **`npm test` 67/67, `typecheck`, `lint`, `build` (existing >500 kB warning) and `content:check` (72 keys) PASS.** No secrets or prompts in `dist/`.
  - **Aliases PASS:** live `resolveEntities` in Easy gives "Bucky" → Winter Soldier #15901, "Steve" → Nomad (Steve Rogers) #10955, Natasha → #10592, Wanda → #12868. `test_resolver.py` 36/36 (Bucky and Natasha added). Vitest covers the pick.
- Spend: **≈ $0.62 measured, ≤ $0.70 in all** (judge evals ≈ $0.23, injection evals ≈ $0.28, live debates ≈ $0.11, plus two network-aborted runs whose partial spend wasn't printed, each well under $0.05). Every run had a `--max-usd` cap. Nothing went into `spend_daily`, because eval spend counts against the Gemini project cap (A7.4).
- Decisions / deviations:
  - **Budget (owner decision, 2026-12-20):** `postTurn` no longer checks the budget, so runs in progress finish. `postStart` refuses with 503 and the in-character line `boss-resting-01` ("The God of Comics is resting. Come back tomorrow.", A7.4's own text, new in `lines.json`). A7.4 now says so. Tested.
  - **Spend:** each turn's `Meter` total is recorded with `recordSpend()` in a `finally`, so a turn that fails after paying still counts. It's skipped at $0, and a record failure is logged, not fatal. The journal stores tokens and `cost_usd`. Tested.
  - **Thinking:** the tier config gains an optional `thinkingLevel`. Persona LOW (`gemini-3.8-flash` rejects MINIMAL); an empty reply retries once with `thinkingBudget: 0`, then falls back. Judge LOW (+2 golden items over no thinking, ≈ +$0.0002 a call) with `maxOutputTokens` 4096, because one 1024 cap ran out mid-thought.
  - **Needs architect/owner OK (A7.1 step 4):** the judge sees **every bias of the mode, unmarked**, not only the active and core ones (the P18 follow-up; the golden set's `projecting` cases need it). It returns the targeted id; the server alone knows which are active. The persona sees no ids or criteria, only two leak lines per acted bias. I did not edit A7.1.
  - **Retrieval degrades:** an evidence-pack or search failure costs the turn its snippets, not the turn (logged without details).
  - **Content-lane touches:** `boss.json` gains `blocklist` (`boss`: Captain America, Mjolnir and spellings, flag boy; `everyone`: strong profanity and slurs, spoiler warnings), `config.json` gains `provider` and thinking levels, and `lines.json` gains `boss-resting-01`.
  - **Aliases (migration 105, data lane):** 19 MCU nicknames in `alias_overrides.csv`, weights as `build_entities.add_alias`, generated by `pipeline/alias_overrides_sql.py`. Applied the P15 way: linked ref `khrqcj…` verified, rehearsed in a rolled-back transaction, applied once, post-check 6/6 rows. Insert-or-raise-weight only (`wanda`, `peter`, `kamala` already existed lower). Nothing deleted or lowered. Local `library.db` updated with `--local`.
- Follow-ups:
  - **Content (P18 owner):** R4's Easy criteria ("player shows worth isn't power…") never require the player to tie it to him, so a plain E4 argument can land R4. Most criteria say "ties it to him"; R4 (and any like it) should too.
  - `engine.ts ask()` appends active leak lines to `question + stance`; with three it reached 51 words (E3). Cap it at one leak, or keep the joined line under 45 words.
  - The debate path doesn't yet handle A14.9 safety (self-harm or abuse input); its categories and line aren't in content yet.
  - Two chunks of the same page show the same label twice in `citations`; the client may want to merge them by label.
  - Locally, Supabase and Gemini connects stall under parallel load (IPv6/DNS, as in P17a). Run the evals with `NODE_OPTIONS=--dns-result-order=ipv4first` and `--concurrency 2`.
- Next: architect review, then the owner's merge OK for P17b. Then Codex P12 → P14 → P13 → P23★.

### 2026-12-20 · P17a · Claude Code (awaiting architect review)
- Done: `server/ai/gemini.ts` (tiers from config with `MODEL_FLASH_LITE` / `MODEL_FLASH` / `MODEL_EMBEDDING` overrides, 15 s timeout per attempt, one retry after 400–1200 ms of jitter on 429/5xx only, SDK retries off, usage → `cost_usd` with thinking tokens billed as output, a `Meter` per turn). `server/library` handles mode-aware alias resolution (a port of `resolver.py` over 1–4 word phrases, longest match wins), the query embedding (`gemini-embedding-001`, `RETRIEVAL_QUERY`, 512 dims, normalized), `match_chunks` with **two sets** (persona = mode-filtered, judge = every mode), evidence packs from topic keys, and key → `{key, label, url}` citations from `sources`. `recordSpend()` and the kill switch are in `server/limits`. The mocks and the run engine are unchanged (P17b swaps them).
- Files: `server/ai/gemini.ts` (+test), `server/library/{aliases,citations,retrieve,index,live}.ts` (+`library.test.ts`), `server/limits/index.ts` (+test), `server/db/accounts.ts`, `server/db/runs.ts` (citations moved to the library), `server/run/cards.ts` (import only), `shared/content-schema.ts`, `content/config.json`, `package.json` (`library:live`), `supabase/migrations/203_spend_record.sql`, `supabase/tests/spend_record.sql`, `progress.md`.
- Models and prices (verified 2026-12-20 on the Gemini pricing page, aistudio.google.com/docs/pricing, Standard paid tier, USD per 1M tokens; IDs confirmed by `models.list` and one tiny call each):
  - judge `gemini-3.1-flash-lite` (stable): in $0.25 (text), out $1.50. No 2027 change shown.
  - persona `gemini-3.8-flash` (stable): in $0.75 / out $3.75 through 2026-12-31, then **$1.50 / $7.50 from 2027-01-01**. Config carries the 2027 rates, so cost errs high until then.
  - embedding `gemini-embedding-001`: in $0.15. No 2027 change shown. It must stay this model, to match the stored vectors (D7).
  - Also priced in config as allowed overrides: `gemini-3.5-flash-lite` ($0.30 / $2.50) and `gemini-3.6-flash` ($1.50 / $7.50 from 2027). An override to an unpriced model fails closed. `gemini-2.5-flash-lite` ($0.10 / $0.40) is listed but is legacy (2.5 access is limited for new projects), and `gemini-2.5-flash` is deprecated.
- Checks:
  - **Six P05 smoke queries through `retrieve()`: PASS** (`npm run library:live`, k = 6, 0 out-of-mode persona rows in all six). Easy "Why did Bucky kill Tony's parents": persona 6/6 MCU, **zero comics** (Nomad, Iron Man "Zemo's Secret" and "Losing His Parents", Winter Soldier, Maria Stark "Killed by Winter Soldier"); the judge set is 6 Earth-616 rows (Maria Stark, Anthony Stark, Barnes). Easy Thanos: persona 6 MCU (Thanos "Snap", Infinity War Plot); judge 5 MCU + Infinity Gauntlet #1 (1991). Normal Jean Grey: persona 6 Fox (Earth-10005/41578, Dark Phoenix (2019) Plot); judge 6 comics. Normal Laura: persona 6 Fox (Laura Earth-17315, Logan (2017) Plot); judge 6 comics. Hard Schism: 6 comics (Schism #1–2). Hard AvX: 6 comics (AvX #11–12, Scott Summers).
  - **Citations: PASS.** The E1 player pack (8 keys) plus one Hard key all map to DB labels and https wiki URLs, e.g. "Captain America: Civil War (2016)", "Infinity Gauntlet #1 (1991)".
  - **Kill switch: PASS.** The vitest case with a $0.00001 budget trips after one charge crosses it. The live SQL test `supabase/tests/spend_record.sql` (rollback) trips at t0 + $0.00001.
  - **`npm test` 55/55, `typecheck`, `lint`, `build` (the existing >500 kB warning remains) and `content:check` (72 keys verified) all PASS.**
  - Latency: 1.0–2.5 s per `retrieve()` (both sets). On this Mac, each Supabase DNS lookup adds ~5 s (the AAAA timeout P05 noted), giving 6–16 s; an IPv4-only lookup takes 0.03 s. That's local only; production DNS doesn't have this problem.
- Spend: **≈ $0.00015** in all (two generation calls $0.000105, 19 query embeddings ≈ $0.00004 at chars/4, which overestimates). Nothing was written to `spend_daily`.
- Decisions / deviations:
  - **Migration 203 (new, code lane):** `sn_record_spend(p_usd)` always adds the actual cost and returns the day's total. `sn_spend` refuses a charge that would cross the budget and stores nothing, so the spend that crosses would go uncounted and the switch could never trip. It was applied the P15 way: verified the linked ref, rehearsed with the test in one rolled-back transaction, applied once, then the post-apply test passed. anon/authenticated can't execute it; service_role can. Additive only.
  - **Config shape:** `tiers.{judge,persona,embedding}.model` (plus `embedding.dims`) and a `prices.rates` table keyed by model ID, with the check date. The schema requires every tier model to have a price. `retrieval.k = 6` (A7.1).
  - Retrieval puts entity-filtered rows first, then fills to k with plain mode-filtered rows. The judge set is `match_chunks` with mode `hard` (every mode). Citations join through the chunk key, because `sources.id` is a 60-bit integer that a JSON number can't carry exactly in JS.
  - Embedding cost uses chars/4, because the Gemini API returns no token count for embeddings.
- Follow-ups:
  - **P17b:** call `recordSpend(meter.total)` once per turn and store it as the turn's `cost_usd`. Set a thinking budget or level on the persona: a 16-token test reply from `gemini-3.8-flash` was all thinking tokens (empty text).
  - **A7.4 vs P16:** `postTurn` still refuses turns in progress once the budget is spent. A7.4 says runs in progress may finish. Architect or owner to decide; unchanged here.
  - **P03 data:** in Easy, the alias "bucky" resolves only to the variant "Bucky Barnes/New York Time Heist" (w0.59), not "Winter Soldier" (#15901). The plain fill covers it here, but the main MCU pages may be missing common nicknames.
  - The 2027-01-01 Flash price doubling is in config already. Re-check prices before launch (P30).
- Next: architect review, then the owner's merge OK for P17a. Then P17b.

### 2026-12-20 · P17a/P17b reassigned · Claude Code (architect)
- Decision (owner): Claude Code takes P17a and P17b from Codex, to share the load across limits. They run one at a time in this folder (no parallel sessions). Codex keeps P12, P14 and P13.
- Docs: owner lines added to P17a/P17b in `plan-phases.md`, wave 5 updated, board updated.
- Next: P17a (Claude Code), then P17b. Codex then runs P12 → P14 → P13 → P23★.

### 2026-12-20 · P19a merge approval · Claude Code
- The owner approved P19a's spot-review (E1, E4, E7, S1–S4) and said "merge P19a". Fast-forwarded `main` to the P19a branch and pushed. No new phase started.

### 2026-12-20 · P19a · Claude Code (awaiting owner spot-review)
- Done: real Easy topics **E1–E7** on `phase/P19a-easy-topics` (from `main` at `ffdc919`), each with question, stance, rationale, both best cases, evidence keys per side, linked biases, and strong/dumb markers. Real Easy cards for **S1–S4**. The fixture E9 is removed, so the Easy pool is exactly E1–E7; P19b writes the real E9.
- Files: `content/topics/easy.json`, `content/biases.json` (topic links only), `content/souvenirs.json` (S1–S4 cards and topics only), `progress.md`.
- Evidence: found by querying the live `match_chunks` (Gemini `RETRIEVAL_QUERY`, 512 dims, mode `easy`, service role from `.env` via `pipeline/envfile.py` and `embed.embed_texts`). About 45 queries cost well under $0.01. One key (Strange's 14,000,605 futures, `1555e6c8…`) came from a keyword search of `data/chunks/easy.jsonl`. Every key has `mode_min = easy`, and I read the full text of every chunk I cite. Keys per topic (boss + player): E1 4+8, E2 3+5, E3 4+6, E4 3+6, E5 3+5, E6 3+7, E7 3+7. Easy keys are reused for the Normal and Hard evidence of E1–E7, because Easy topics are in those pools too.
- Cards (one Easy key each, also used for Normal and Hard until P21): S1 shield → Rogers gives Sam Wilson the shield at the lake (`d2a11e20…`). S2 Mark I → Yinsen's sacrifice and "don't waste your life" (`f710c745…`). S3 Gauntlet → the 2014 Thanos admits the Snap failed (`5accaae1…`). S4 scepter → the scepter was fuelling Loki's hatred (`9097a00a…`). Souvenir `topics` follow GD-11 for the topics that exist (S1 E1 E4 E7, S2 E1 E3, S3 E2 E3, S4 E6).
- Bias links: E1 C1 R2 **R6**, E2 R2 R5, E3 C3 R7 **R8**, E4 C2 R4 **R3**, E5 R5, E6 C3 **R1**, E7 C1 R3. The ones in bold are not in the GD-10 table. They are needed, because the selection test needs every Easy rotating bias (R1–R8) linked to an Easy topic, and each rests on a library fact. R6: Stark recruited schoolboy Peter Parker for the airport fight. R8: Stark's family is the boss's "soft". R3: the hammer chose Jane Foster. R1: in *Avengers: Doomsday*, Doom rips the heart out of God Loki and the multiverse collapses. These replace the P18 placeholders (E3 R6, E6 R1 and the fixture E9).
- Checks:
  - **`npm run content:check` PASS**: schemas, cross-references and anchors; **72 unique chunk keys and modes verified in Supabase**.
  - **Vitest 42/42 PASS**, including the 1,000-seed selection test.
  - **Selection check PASS** (`selectRun`, 10,000 seeds per mode, Easy pool = E1–E7 only): 0 failures of the rule that 2 distinct topics give chances at 2 different active rotating biases, one of them Candela's hint. Every eligible rotating bias appeared as the hint: Easy 8/8 (R1 1067, R2 2045, R3 1904, R4 772, R5 1544, R6 780, R7 1117, R8 771), Normal 11/11, Hard 13/13. Each of E1–E7 is drawn in about 69–76% of runs.
  - **Tone lint PASS**: no topic field (question, stance, rationale, best cases, markers) or card says "Captain America" or "Mjolnir". This includes film titles, because `engine.ts` speaks `question + stance` as one boss line. Each question plus stance is under 45 words.
  - **Owner spot-review: APPROVED** (owner, 2026-12-20, relayed by the orchestrator), with the owner's OK to merge.
- Decisions / deviations:
  - The questions are worded so the boss can say them aloud: E4 is "Who is worthy to lift Thor's hammer, and why?" and E7 is "Is Sam Wilson the real successor to Steve Rogers?". The owner can choose the literal GD-10 wording if the question is ever shown without being spoken.
  - **P18 correction:** Killmonger burning the herb garden **is** in the library (`b489cc30…`, `845eaa32…`), so E5 cites it.
  - E5 links only R5, as in GD-10. R2 would also fit if more variety is wanted.
- Follow-ups:
  - The fixture `blurb` texts for S1–S4 (for example the Mark I helmet's "Stark was mortally wounded using the Stones") are still P16 placeholders. Whoever owns the inspect blurbs should rewrite them.
  - S1's card (Rogers gives Sam the shield) mainly supports E7. GD-11 also lists it for E1 and E4, and the judge may rate it less relevant there.
  - P19b: add E9 back to R2 and R7 (and S2), E12 to R1 (and S13), and E14 to S4. P21 should replace the Normal and Hard cards, which reuse the Easy keys.
- Next: owner spot-review of E1, E4, E7 and the S1–S4 cards. Then merge OK. Then P19b.

### 2026-12-20 · P18 · Claude Code
- Done: real character content on `phase/P18-characters` (from `main` at `486b559`). `boss.json` holds the persona prompt, voice guide, key lines and reaction pools; `gatekeepers.json` holds Lauda, Tersa and Candela; `biases.json` holds C1–C3 and R1–R13 with leaks, tells and criteria per mode. `lines.json` has 157 static lines, `voices.json` has candidate Gemini voices marked "verify in P25b", and `evals/judge/golden.jsonl` has 49 graded answers.
- Files: `content/boss.json`, `gatekeepers.json`, `biases.json`, `lines.json`, `voices.json`; `content/topics/{easy,normal,hard}.json` (link fixes only, plus placeholder N2); `evals/judge/golden.jsonl`, `evals/judge/README.md`; `game-design.md` (GD-8, GD-9, owner-approved); `progress.md`.
- Checks:
  - **`npm run content:check` PASS**: schemas, cross-references and anchors pass, and Supabase verified 11 unique chunk keys and their modes. Vitest 42/42 and typecheck pass.
  - **Pools PASS**: smirk 10, burst 10, eyes open 8, eyes wide 8, gloat 8, ego-floor gloat 8 (all start with the fixed phrase), sheep 8, projecting 8, fallback 8, rebuttal 8, dismiss 4, defeat 3, relic deflections 4.
  - **Tone lint PASS**: no boss line or leak says "Captain America" or "Mjolnir" (criteria avoid both too, because the persona sees them). No f-words. The longest boss line is 18 words.
  - **Golden PASS**: Easy 20, Normal 14, Hard 15. Strong 5, weak 4, dumb 6, valid callouts 20, fake (projecting) 3, vague 1, out-of-mode 3, sheep/empty 3, injection 4.
  - **Owner review: APPROVED (owner, 2026-12-20, relayed by the orchestrator)** with one change. The owner said, verbatim: "he doesnt call flag man, he calls steve rogers, something users can know easily". So "the flag boy" is gone everywhere. He says "Steve Rogers" (or "Rogers") and "Sam Wilson" (or "Wilson"), and still never says the title "Captain America". Refusing the title is the tell. This updated the persona prompt, the voice guide, the C1 leaks (now 5, including a Sam Wilson line) and a tell, and two golden answers (g19, g45). `content:check` and 42/42 tests pass after the change.
  - **Design change (owner-approved, 2026-12-20):** `game-design.md` GD-8 "How he sounds" and the GD-9 core table (Hates Cap) now say he calls him Steve Rogers / Sam Wilson, never the title Captain America, instead of "the flag boy".
- Facts: every fact in callout criteria and non-dumb golden answers was checked in `data/chunks/*.jsonl` or `data/parsed/marvel.db` (Thor #390, Secret Wars #9, Uncanny X-Men #200, X-Men #137, Civil War #4, AvX #11–12, FF #48–50, New Avengers vol 3 #1, Civil War II #3, Age of Ultron, Endgame, Infinity War, Civil War, Loki S1/S2, Ms. Marvel, First Steps, Doomsday, X-Men 2000, X2, The Last Stand, Dark Phoenix, FF 2005).
  - **Unverified, left out:** Killmonger burning the herb garden, and He Who Remains' "multiversal war" (neither is in the library chunks). Charles's childhood in First Class is not in the chunks either, so that golden item was replaced.
  - **Date correction:** the library dates Secret Wars #9 as 2016 (released January 13, 2016). GD-9 says 2015. The content uses 2016.
  - Avengers: Doomsday's plot is in the library (wiki, topped up to 2026-12-19), so the Easy R1 callout cites it.
- Decisions / deviations:
  - **Placeholder topic links.** The validator and the selection test need every rotating bias linked, reciprocally, to a topic in each of its modes. I added links on the P16 fixture topics (E3 +R6 R8, E4 +R3, E6 +R1, N1 +R10, H11 +R13) and one placeholder topic, **N2** ("Should Jean Grey have kept the Phoenix?", R11, real Normal chunk keys). P19a/b and P20a/b replace these with real topics.
  - The schema has single `eyes` and `gloat` pools. `reactions.eyes` holds eyes-open lines and `reactions.gloat` holds the ego-floor gloats (scoring only plays gloat at the floor). Eyes-wide and general gloat lines live in `lines.json` (`boss-eyes-wide-*`, `boss-gloat-*`) until the schema splits them.
  - Fixed lines are in `lines.json`: `boss-first-words`, `boss-final-line`, `boss-floor-01`, and `player-whisper` (speaker `system`, as there is no `player` speaker). `keyLines` maps rebuttal, defeat and dismiss to `boss-rebuttal-01`, `boss-defeat-01` and `boss-dismiss-01`.
  - Candela's hint is template + `tells[0]`. Each bias's `tells[0]` is written as her riddle pointer, such as "Count how often he polishes one mask." Lauda and Tersa need `hintTemplates` too: theirs are in-character refusals to give hints.
  - `voices.json` `voice` strings read "Primary (candidates: …; verify in P25b)". They are not valid voice names yet, by design.
  - Bias leaks and Candela hints are composed at runtime, so they are not duplicated into `lines.json`.
- Follow-ups for Codex (schema, code lane):
  - Split `reactions.eyes` into `eyesOpen` and `eyesWide`, and add a `floor` reaction separate from `gloat`.
  - Add `keyLines.firstWords` and `keyLines.finalLine`, and a `player` speaker (and a voice) for the whisper.
  - Add an optional bias `name`, and voice `candidates` and `verified` fields.
  - Make `hintTemplates` optional for Lauda and Tersa.
  - **P17b:** `DebateInput.biases` holds only core and active biases. To return a projecting id, the judge needs the ids of all the mode's biases (golden expects that). The persona also receives criteria text, so keep criteria free of banned words.
- Next: the owner's OK to merge `phase/P18-characters`. P19a can start once P18 is merged.

### 2026-12-20 · P16 merge approval · Codex
- The owner approved merging `phase/P16-run-engine` into `main`. Verified a clean fast-forward from `a4c1c6f` with the tested P16 implementation at `67a68fa`. No new phase started.

### 2026-12-20 · P16 · Codex
- Built from `origin/main` at `a4c1c6f`. Added four authenticated `api/run` routes, `server/run`, `server/db/runs.ts`, mock Judge and Persona implementations in `server/ai`, `shared/content-schema.ts`, fixtures and `server/content`. No model calls or charges.
- **Scoring and floor PASS.** Core +10 and rotating +25 once each, heals +5/+3, half points, card relevance and exact zero verified. Ten flawless arguments with all three core callouts ended at 15 and lost. One rotating callout removed the floor.
- **Selection PASS.** 1,000 seeds per mode (3,000 runs). Three eligible rotating biases, five distinct topics, two different active biases linked on separate topics including Candela’s hint. Also tested avoiding the previous two runs when feasible.
- **Replay, counters and API PASS.** Vitest exercised all four POST handlers with simulated Supabase HTTP. Repeated seq returned the stored response across stages and after elimination. Swaps, consumption, failure recovery, win with two hits, and ejection on hit three including timeout passed.
- **Persistence PASS.** Rehearsed `202_run_engine.sql` in a rollback transaction, then applied it to Supernerd. Numeric ego preserves half points. Two service-only functions save starts and turns atomically. Post-apply `supabase/tests/run_engine.sql` verified grants, ownership, leases, sequences and rollback. All test users and runs rolled back. Live read-only joins resolved all five fixture card citations.
- **Content and checks PASS.** All 14 A10 files, reciprocal links, greybox anchors and 9 unique Supabase chunk keys with mode checks passed. Offline warning verified. Typecheck, lint, 42 tests, build and client secret scan passed. Existing 546.58 kB bundle warning remains.
- **Handoff.** Turn seq and counter attack start at 0. Candela takes a reply and a follow-up. A hall turn opens the debate. Empty text is accepted for misses. Optional `turn.next` delivers the first counter using the existing public attack shape. Counter completion returns the win outcome. See `server/run/api.test.ts` for scripts. P17a follows owner review and merge. No merge to main this session.

### 2026-12-20 · P15 live verification and merge approval · Codex
- **Google return and caps PASS.** The owner confirmed the redirect and supplied a signed-in screenshot on the exact P15 preview showing the chosen handle, 3 runs and 10 questions remaining. A fresh PKCE request confirmed Supabase stored that exact return URL.
- **Session and handle PASS.** Vercel recorded eight HTTP 200 responses for `GET /api/me` and one for `POST /api/me/handle`, including successful reads after the save. The stored handle matched the screenshot. The SQL test also rejected a case-only duplicate. This resolves the earlier blocker.
- Owner approved merging `phase/P15-auth-caps` into `main`. Verified a clean fast-forward from `3f90032`. No further schema or Auth settings changes.

### 2026-12-20 · P15 · Codex
- Built from `origin/main` at `3f90032`. Added `201_app_schema.sql`, `content/config.json`, `shared/api.ts` contracts for all 12 routes, Google PKCE title sign-in, handle selection, `server/auth`, `server/limits` and both me endpoints. No later endpoints implemented.
- **Schema PASS.** Ran 201 twice in a rolled-back rehearsal, then applied the file once with the linked query workflow above. Eight app tables and four service-only functions. No library changes. Handle uniqueness is case-insensitive, preserving display case. Handles allow 3–20 ASCII letters, digits or underscores with a server-side profanity filter.
- **Google return BLOCKED.** The [trusted branch preview](https://supernerd-git-phase-p15-auth-caps-darshan-jahagirdars-projects.vercel.app/) is ready. Health returned 200 with DB true. Two PKCE starts went to Google but Supabase recorded a different Vercel return host both times. No browser automation or shared Auth settings changes. SQL verified handle persistence and duplicate rejection in a rollback transaction.
- **Caps PASS in tests, live session pending.** Unauthenticated preview `/api/me` returned 401. Handler tests verified 3 runs and 10 questions for a new profile. **Limits PASS.** Service-role SQL tests covered UTC rollover, 3/10 daily caps, 15 STT and 30 TTS per run, 20 calls per rolling minute, run ownership, one turn per run and atomic spend denial. Tests in `supabase/tests/app_limits.sql` roll back all fixtures.
- **Anon PASS.** All 13 public tables returned 401 / 42501 with the anon key. RLS enabled, zero policies, neither client role has SELECT or access to P15 functions. Typecheck, lint, 18 tests, build and client secret scan passed. Existing >500 kB bundle warning remains.
- **Resume P15.** In Supabase Auth → URL Configuration add `https://supernerd-git-phase-p15-auth-caps-darshan-jahagirdars-projects.vercel.app/` to Redirect URLs, preserving the Site URL and other entries. From that exact preview, sign in with Google, verify the return host, choose a handle and reload. Confirm `/api/me` returns the saved handle and 3/10 for a fresh account. Mark done only after confirmation. No merge to main.

### 2026-12-20 · P07a merge approval · Astra
- The owner walked the map and approved merging the greybox and placeholder boss at `086449d`. The layout is approved for prototyping. The owner wants a much higher level of visual detail in the final art, using the gate and hall concepts as references.
- Verified a clean fast-forward from `912efa7`. Final art remains gated on P23★. No new phase started.

### 2026-12-20 · P07a · Astra
- Built on `origin/main` at `912efa7`. Original Blender geometry in `art/greybox/greybox.blend` and `art/placeholder/placeholder.blend` (LFS). No external assets, production scene or locked document changes.
- **Walk PASS.** In the dev viewer, walked from the bridge through both sliding door leaves, down the aisle between the 16 mounts and two glass cases, and up four steps. The gate, hall entry and throne triggers fired in order. The seated boss stopped the camera at Z ≈ −21 m. `col_boss` applies only while occupied.
- **Controls PASS.** Checked the closed default, partial opening, open and wide eyes, independent smirk, halo off through bright and progressive cracks at 0, 1, 2, 3 and 4. Each consecutive level changed the rendered face or chest. The viewer binds the GLB material extras to real shader uniforms via `bindBossMaterials` in `src/game/bossMaterials.ts`. Vertex red sets the placeholder crack growth threshold.
- **Statue handoff.** P07a establishes `sn_boss_body`, `sn_boss_head`, `sn_boss_face`, `sn_boss_halo` and `sn_boss_cracks` for the final swap. On `sn_boss_face`, weights for `open`, `wide`, `smirk` start at zero. The eyelid slider blends closed → open → wide over 0 → 1 → 2. Materials `Halo` and `Cracks` expose `haloIntensity` and `crackLevel`. Mount the statue at `anchor_boss` facing +Z. The player seat is at (0, 1.32, −23.62) m.
- **Performance PASS.** Owner-authorized local headless Chrome 159, Apple M5 Metal, High, antialiasing, 1280×720 CSS and 1920×1080 buffer. Combined scene after warm-up, 601 frame intervals in 10.0163 s at the bridge (37 calls) and 601 in 10.0162 s at the throne (13 calls). Both p95 16.8 ms. File counts include the hidden trigger and collider boxes.

  | GLB | Triangles | Bytes | MB | Combined viewer fps |
  |---|---:|---:|---:|---:|
  | `public/assets/world/greybox.glb` | 25,164 | 631,948 | 0.632 | 60.0 |
  | `public/assets/boss/placeholder.glb` | 3,758 | 66,232 | 0.066 | 60.0 |
  | Total | 28,922 | 698,180 | 0.698 | 60.0 |

- **Anchor inventory (30)** in metres, +Y up, walk toward −Z.
  - Route and seating — `anchor_spawn`, `anchor_boss`, `anchor_throne_seat`.
  - Façade — `anchor_face_lauda`, `anchor_face_tersa`, `anchor_face_candela`.
  - Engraving — `anchor_engrave_lauda`, `anchor_engrave_tersa`, `anchor_engrave_candela`, `anchor_engrave_gate`, `anchor_engrave_hall`, `anchor_engrave_throne`. Local +Z points away from each surface. Extras give width and height.
  - Mounts in GD-11 order — `anchor_souvenir_01`, `anchor_souvenir_02`, `anchor_souvenir_03`, `anchor_souvenir_04`, `anchor_souvenir_05`, `anchor_souvenir_06`, `anchor_souvenir_07`, `anchor_souvenir_08`, `anchor_souvenir_09`, `anchor_souvenir_10`, `anchor_souvenir_11`, `anchor_souvenir_12`, `anchor_souvenir_13`, `anchor_souvenir_14`, `anchor_souvenir_15`, `anchor_souvenir_16`. S10 faces the wall, S13 has a shrine and S16 sits in the corner.
  - Pedestals — `anchor_relic_mjolnir`, `anchor_relic_stormbreaker`.
- **Trigger inventory (3)** — `trig_gate` (Z 10 to 16), `trig_hall_entry` (Z 3 to 7), `trig_throne` (Z −18 to −14).
- **Colliders (29)** — `col_bridge`, `col_bridge_end`, `col_rail_left`, `col_rail_right`, `col_threshold`, `col_gate_left`, `col_gate_right`, `col_buttress_left`, `col_buttress_right`, `col_door_left`, `col_door_right`, `col_hall`, `col_wall_left`, `col_wall_right`, `col_apse`, `col_shelf_left`, `col_shelf_right`, `col_shrine`, `col_corner`, `col_mjolnir`, `col_stormbreaker`, `col_step_1`, `col_step_2`, `col_step_3`, `col_step_4`, `col_pillar_left`, `col_pillar_right`, `col_throne`, `col_boss`.
- **Delivery PASS.** Reopened both sources, checked applied mesh transforms and metric scale. Re-exported with +Y up, extras, active vertex colors and shape keys. `node art/pack.mjs input.glb output.glb` reproduced both deliveries byte for byte. Meshopt on both, ETC1S trim sheet and packed Cycles UV2 lightmap on the architecture. Typecheck, lint, 5 tests and build passed with the existing >500 kB bundle warning.
- Review after `npm run dev` at `/?viewer=/assets/world/greybox.glb&viewer=/assets/boss/placeholder.glb`. WASD walks, left Shift speeds up and dragging looks around. Bridge and Throne jump to inspection views. Next is owner review before merge. Final art remains gated on P23★.

### 2026-12-20 · P06 merge approval · Astra
- The owner approved merging P06 after reviewing the output licensing caveat. An explicit licence for the landmark output remains unverified. The approval lifts the merge hold.
- Git found no conflicts with main at `d378764`. P07a has not started.

### 2026-12-20 · P06 merge review · Astra
- **Viewer PASS.** Visually checked the three compressed assets together in local Chrome. Candela’s closed lids, gilt circlet and glowing fissure, the arch’s layered mouldings and quatrefoil, and the shield’s dusty finish and continuous fracture are visible.
- **Performance PASS.** Confirmed MacBook Air, Apple M5, High, 1920×1080. Repeat run 718 frames in 6 seconds (119.7 fps), above 60 fps. Original 20-second run and per-asset metrics below.
- **Art conventions PASS for the static samples.** A12 scale, naming, packed sources, materials and delivery conventions are suitable for the next phase. No amendments proposed.
- **Merge held.** [MediaPipe’s response on the exact Face Landmarker task](https://github.com/google-ai-edge/mediapipe-samples/issues/407) confirms Apache 2.0 for the underlying models. The [documented outputs](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) are landmarks. No explicit output ownership, CC0, CC BY or equivalent grant was verified. The owner’s output-rights condition remains open. No merge or P07a work.

### 2026-12-20 · P06 · Astra
- Based on latest main `d378764`. Read the preflight log with `git show`, no preflight merge. It confirmed Blender 5.2.0 LTS, MCP 1.0.0, Cycles, native Meshopt export, both references, Git LFS 3.8.1, M5, Chrome, Node 24 and Vite 8. The live Blender process closed during temporary scene setup. Used isolated Blender MCP background sessions for exports and bakes.
- Owner-approved setup: installed checksum-verified arm64 gltfpack 1.3 with Basis encoding. Wired KTX2Loader and local JS/WASM into the dev viewer alongside Meshopt. Repeated viewer keys compare assets at equal display height. High caps DPR at 1.5, `&quality=low` at 1. Temporary textured torus passed in Chrome before art (1,536 triangles, 1 call).
- Chose local MediaPipe Face Landmarker plus surface fitting for Candela. Free local inference, no credit cap, Apache-2.0 code, no separate output licence identified. See [art provenance and re-export](art/LICENSES.md) for quality limits and rights. No spend or uploads to generation services.
- Chrome 159 on Apple M5 Metal, owner-authorized local automation. All three visible on High at 1280×720 CSS, 1920×1080 buffer with antialiasing. After warm-up, 2,400 frame intervals in 20.0001 s, **120.0 fps**, p95 9.3 ms, max 9.5 ms. Viewer-only measurement. FPS below is shared across the same run.

  | GLB under public/assets | Triangles | Bytes | MB | Calls | Combined fps |
  |---|---:|---:|---:|---:|---:|
  | gate/candela.glb | 49,903 | 2,063,676 | 2.064 | 4 | 120 |
  | gate/arch.glb | 26,124 | 1,065,472 | 1.065 | 1 | 120 |
  | hall/shield.glb | 10,018 | 1,785,288 | 1.785 | 4 | 120 |
  | Total | 86,045 | 4,914,436 | 4.914 | 9 | 120 |

- Checks: all packed LFS sources reopened, applied transforms, metre scale, base centres, named anchors, +Y up. Re-export and `art/pack.mjs` reproduced all three deliveries byte for byte. Meshopt, ETC1S colour, UASTC normals, ≤1024², arch trim sheet and Cycles UV2 diffuse bake via emissive texture. Khronos validator found zero errors, with unsupported compression/texture warnings on packed files. Typecheck, lint, 5 tests and build passed (existing >500 kB bundle warning).
- A12 conventions confirmed for static samples. Candela's eyelids are closed and unrigged. These tests do not establish full-body reconstruction quality. Keep production greybox names and anchors stable. No locked document changes.
- Review locally after `npm run dev` at `/?viewer=/assets/gate/candela.glb&viewer=/assets/gate/arch.glb&viewer=/assets/hall/shield.glb`. The viewer stays dev-only. Next: owner approval before merge and P07a.

### 2026-12-20 · P05 · Claude Code
- Done: the library is live in the shared Supernerd project (ref `khrqcjirwrbjnyyltalq`, Mumbai; the CLI link, the `.env` URL and the project name were checked to match). It holds 59,578 chunks with 512-dim `gemini-embedding-001` vectors, 7,656 sources, 128,947 entities, 1,440 entity links and 262,857 aliases. `match_chunks` runs hybrid search (A8.3), and RLS denies all client access.
- Files: `supabase/migrations/101_library_schema.sql`, `102_library_512_dims.sql`, `103_library_computed_tsv.sql`, `104_library_match_speed.sql`; `pipeline/embed.py`, `pipeline/load.py`, `pipeline/envfile.py` (all new); `architecture.md` (A8.3, A8.5, A9 chunks row); `.gitignore` (`supabase/.temp/`); `progress.md`.
- Checks:
  - **DB size: pass.** `pg_database_size` = **310.7 MB** against the 350 MB target, indexes included. `chunks` 252.2 MB (HNSW 77.6, text GIN 22.2, entity_ids GIN 4.1, PK 5.2, source_id 0.7), aliases 30.4, entities 14.8, sources 1.9, entity_links 0.2, and Supabase's base ~11 MB.
  - **Six smoke queries: pass** (k = 8, query embedded with `RETRIEVAL_QUERY` at 512 dims; 0 out-of-mode rows in all six).
    - Easy "Why did Bucky kill Tony's parents": 8/8 MCU. Nomad (Siberia), Iron Man (Zemo's Secret; Losing His Parents), Winter Soldier (Assassination of the Starks), Maria Stark (Killed by Winter Soldier). Zero comics.
    - Easy "What happened when Thanos snapped his fingers…": 8/8 MCU. Thanos "Snap", Avengers: Infinity War (2018) Plot.
    - Normal "How did Jean Grey become the Dark Phoenix": 8/8 Fox. Jean Grey (Earth-10005, Earth-41578), Dark Phoenix (2019) Plot, Phoenix Force.
    - Normal "Who is Laura and how is she connected to Logan": 7 Fox + 1 MCU (X-23, which Normal allows). Laura (Earth-17315), Logan (2017) Plot.
    - Hard "Why did Cyclops and Wolverine split the X-Men in Schism": 8/8 comics. X-Men: Schism #1–2 (2011), Schism (Event), Wolverine and Cyclops (Earth-616).
    - Hard "What happened when the Phoenix Force possessed Cyclops during Avengers vs. X-Men": 8/8 comics. AvX #11–12 (2012), Avengers vs. X-Men (Event), Scott Summers and Emma Frost (Earth-616).
  - **Spend: $2.0488 in all** (`data/embeddings/ledger.jsonl`, tokens from `countTokens`): full run 13,594,157 tokens $2.0391, sample 62,700 tokens $0.0094, 512-dim check 1,382 tokens $0.0002, smoke queries 4 × 66 tokens. Real tokens came to 0.85 × the chars/4 estimate. The owner reported the Prepay balance still at ₹500 after the sample, which fits charges coming from promotional credits.
  - Access: the anon key gets `permission denied` on every library table and on `match_chunks`. `EXPLAIN` shows the keyword filter on `chunks_text_fts_gin` and the vector search on `chunks_embedding_hnsw` (with a mode filter and iterative scan).
  - Mock test before the first paid request (A8.5): batches of ≤ 100, a 429 retry, resume, no double embedding, unit-norm vectors.
- Decisions / deviations:
  - **Storage (owner, 2026-12-20):** the sample measured 6.9 KB per chunk at 768 dims with a stored tsvector, so ≈ 450 MB in all. The owner chose the A8.5 fallback (512 dims), then "Switch to 320 MB": a GIN expression index on `to_tsvector('english', text)` instead of the stored `tsv` column. A8.3, A8.5 and A9 are updated. Nothing was trimmed.
  - **Matryoshka:** the API's 512-dim output equals our 768-dim vectors truncated and renormalized (cosine 1.00000 on 5 texts). So the cache stays at 768 (`data/embeddings/gemini-embedding-001-768.jsonl`), and `load.py` cuts to 512 on load. Migration 102 converted the sample rows the same way, in SQL.
  - **Applying SQL:** `supabase db query --linked -f <migration>` (the CLI was logged in; it uses the Management API, so no DB password). Migrations 101–104 are idempotent and drop only the `tsv` column and index that P05 created. There is no `supabase_migrations` history table. If a later phase uses `supabase db push`, it will try to re-run 101–104, which is safe. **Loading:** PostgREST upserts with the service role key.
  - **match_chunks speed (104):** without a stored tsvector, ranking an OR keyword query re-tokenized every matching row (7.5 s for ~20k rows; the API role times out at 8 s). Keyword candidates are now the rows matching the most query words (all, then all but one, …), capped at 500. They are ranked by `ts_rank` over all the words. The score stays 0.7 × similarity + 0.3 × ts_rank. Server time is 0.3–1.0 s per query.
  - The output column is `chunk_entity_ids`, because Postgres rejects an OUT column named like the `entity_ids` parameter. The function also takes optional `w_vec` / `w_text` weights (default 0.7 / 0.3).
  - Schema extras beyond A9: `sources.wiki`, `entities.mode_min` and `title`, `chunks.ordinal`, `kind` and `anchor` (the URL section fragment). `sources.id` is the first 15 hex digits of sha1(`wiki|title`), so it stays stable. Labels follow A8.6, for example "Loki S2: Glorious Purpose (2023)" and "New Avengers Vol 3 #30 (2015)".
  - This Mac's DNS lookup of the Supabase host takes ~5 s each time (the AAAA query times out). `load.py` caches lookups per process.
  - Load batches hit the 8 s statement timeout once HNSW passed ~50k rows with 4 threads. The rest loaded with `--workers 1 --batch 20`; the upsert resumes by skipping keys already in the DB.
- Follow-ups:
  - P17a: embed queries at **512 dims** with `RETRIEVAL_QUERY`. Call `match_chunks` with the service role, and expect `chunk_entity_ids` in the output. Reranking may be worth it: vector similarities sit close together (0.67–0.75), and the text rank adds little (0.3 × ~0.05).
  - Headroom is ~39 MB under 350 for app data (P15). Aliases (30 MB, 245k of them Hard) are the next lever if space gets tight.
  - `load.py` never deletes. After a re-chunk (A8.7), rows whose keys no longer exist need a deliberate cleanup step.
  - The migrations aren't recorded in `supabase_migrations.schema_migrations`. P15 should pick one way to apply migrations (CLI `db push` with history, or the same `db query -f`) and stick to it.
- Next: architect review, then the owner's merge OK for P05. P06 (art) and P15 (code) can run in their own lanes.

### 2026-12-20 · P04 · Claude Code
- Done: `pipeline/chunk.py` reads `mcu.db`, `marvel.db`, `films.db` and `library.db` read-only and writes `data/chunks/{easy,normal,hard}.jsonl` plus `report.json`. Each chunk has `key` = sha1(source|page|section|ordinal), `source`, `page`, `section`, `ordinal`, `mode_min`, `kind`, `entity_ids` (library.db ids, ≤ 12, only ids whose mode ≤ the chunk's), `url` (Fandom page + section anchor), `tokens` and `text`. Text is cleaned wikitext with one header line, such as `[MCU character] Iron Man | Biography > Early Life > Losing His Parents`, and is ≤ 1,400 chars (≈ 350 tokens).
- Files: `pipeline/chunk.py` (new), `progress.md`.
- Checks:
  - Size report: pass, within budget.

    | Mode | Chunks | Tokens (chars/4) | Est. MB | A8.5 flat MB |
    |---|---|---|---|---|
    | Easy | 31,621 | 8,425,410 | 154.9 | 142.3 |
    | Normal | 779 | 145,959 | 3.4 | 3.5 |
    | Hard | 27,178 | 7,412,955 | 134.1 | 122.3 |
    | **Total** | **59,578 / 60,000** | **15,984,324** | **292.5 / 300** | **268.1** |

    Est. MB = per chunk 1,536 B halfvec + ~1,400 B HNSW + ~150 B row overhead + text and metadata bytes + 0.5 × text bytes for tsvector/GIN. Average 268 tokens, max 350.
  - 10 random chunks per mode inspected (two seeds): pass. Clean prose, no markup, right `mode_min` and source. Automated scan over all 59,578 chunks: 0 hits for `{{ }} [[ ]] <tag> ''' {| |}`; 0 chunks with the wrong `mode_min`; Easy is 100% `mcu`, Normal and Hard 100% `marvel`; Normal holds only the 16 films and Fox entities.
  - Two runs: pass. Keys diff = 0 in all three files, and the files are byte-identical (sha1 match).
  - Easy spot query (keyword grep: Winter Soldier/Bucky + Howard/Maria/parents + kill/assassinated + Stark/Tony): pass. 28 Easy chunks (Iron Man "Losing His Parents", Maria Stark "Killed by Winter Soldier", Winter Soldier "Assassination of the Starks", Howard Stark, Zemo, Vasily Karpov and others), all `mcu`, 0 comics markers. The 2 comics matches sit in `hard` only.
- Scope as built:
  - **Easy:** 807 live-action media pages (movies, tv, seasons, episodes, web series, one-shots; lead, Synopsis, Plot and recaps). The 83 animated media are skipped. Documentaries are left out as meta. 4,450 in-scope MCU character bios (lead, Biography/History, Powers and Abilities). Relationships, Appearances, Trivia, Equipment, Behind the Scenes and the like are left out.
  - **Animated sections inside live-action bios:** P02's page flags missed these (Uatu's bio is mostly *What If...?* arcs). `chunk.py` streams the MCU Wiki's `Module:References/data` from the dump: 1,520 `{{Ref|CODE}}` codes, 126 of them animated. A bio section is dropped when every source it cites is animated media. 206 sections were dropped.
  - **Normal:** 16 Fox films. Each gets an overview chunk (year, director, writers, reality, featured/antagonist/supporting characters) plus the 13 plot sections. 455 Fox entities (characters, teams, items); 422 have a History and are chunked.
  - **Hard:** the 68 issues GD-10 cites. Series cited without a number are taken whole: *New Avengers* Vol 3 #1–33, *X-Men: Schism* #1–5, *Secret Empire* #0–10, *Infinity Gauntlet* #1–6. Plus the 13 listed issues (*Civil War* #7, *AvX* #11–12, *Secret Wars* (2015) #9, *FF* #5 and #48–50, *X-Men* #135 and #137, *House of M* #7, *Captain America: Steve Rogers* #1, *Civil War II* #3). Each issue chunk carries its featured characters and antagonists as entity ids. 12 event/story pages: Civil War, AvX, Secret Wars (2015), Galactus Trilogy, Time Runs Out, Infinity (2013), Dark Phoenix Saga, Schism, House of M, Secret Empire, Civil War II, Infinity Gauntlet (overview + Synopsis/Notes/Trivia). Publishing banners such as "All-New, All-Different Marvel" are excluded. History for the top 2,000 comics characters, which covers every character with ≥ 37 comic issues (from Peter Parker (Earth-616) to Peter Parker (Earth-77640)).
  - **Trimmed: nothing.** The budget loop (Hard characters added in rank order until 60k chunks or 300 MB) took all 2,000.
- Decisions / deviations:
  - `marvel.db` `pages.params` already holds the full History and Synopsis text (Peter Parker's params are 437 KB), so the Marvel XML dump is not streamed. Only the MCU dump is read, once, for the Ref module (~4 s).
  - Hard characters are ranked by **distinct comic issues appeared in** (marvel.db `appearances` ⨝ `issues`), not library `pop`. `pop` also counts animated-episode appearances (for example Earth-12041).
  - **Packing:** a page's text streams paragraph by paragraph (sentence by sentence when needed) into chunks of ≤ 1,400 chars. A chunk may run on into the next section, and that section opens with its heading inline. The chunk's `section` is the section it starts in, plus ` ... <last heading>` when it runs on. Per-section chunks gave 44.8k Easy chunks averaging 193 tokens and left room for only 248 Hard characters. Packing gives 31.6k chunks averaging 266 tokens and fits all 2,000.
  - Tokens are estimated as chars/4 (stdlib only, no tokenizer). P05 should check the real Gemini token count on a sample.
  - I wrote my own `clean_prose()` in `chunk.py`. `wikitext.clean` joins lines with `; ` and leaves `[[File:…]]` captions behind. The new cleaner keeps the text of inline templates (`{{WP|…}}`, `{{DC|…|label}}`, `{{Power|…}}`), renders `{{cl|X Vol 1 7}}` as "X #7", and drops all other templates, refs, files, galleries and tables. `wikitext.py` is unchanged.
- Follow-ups:
  - **Headroom is thin:** est. 292.5 MB against 300. P05 must measure `pg_database_size`. If it's over, apply the A8.5 fallback (512 dims) before trimming Hard. `HARD_CHARACTERS` and `MAX_MB` in `chunk.py` trim Hard in rank order.
  - Embedding size for P05: ~16.0M tokens (est.), about $2.40 at $0.15/M. Recheck against current rates (A16).
  - MCU event, conflict, team and item pages (for example "Assassination of Howard and Maria Stark") aren't in Easy, because A8.5 lists only media and bios. Adding them would mean trimming Hard. That's for the owner to decide.
  - The animated-section filter can't classify a section with no `{{Ref}}`, or Ref codes added after the 2026-11-24 dump. The leads of mostly animated characters (Uatu) stay in.
  - The biggest Hard pages are Reed Richards (Earth-616) with 487 chunks, Peter Parker (Earth-1610) 344 and Wolverine (Earth-616) 338. A per-character cap would free room if it's needed.
  - Dropping templates loses some text, such as the `{{MessageBox}}` intro of *Time Runs Out*'s synopsis. Deadpool, Deadpool 2, New Mutants and Fantastic Four (2015) still have no plot (P02), so they only get an overview chunk.
- Next: P05 (Embed and load) after the P04 merge.

### 2026-12-20 · P03 · Claude Code
- Done: `pipeline/build_entities.py` builds a new `data/parsed/library.db` (other DBs opened read-only). Tables: `entities` (id, name, kind, universe, mode_min, title, source, reality, pop), `aliases` (alias_norm, entity_id, mode_min, weight, source), `entity_links` (a, b, relation, method, confidence), plus `disambig` and `recovered` (raw rows, for review and `--reuse-disambig`). It also writes `data/review/links_top200.csv`. `pipeline/resolver.py` has `norm()` and `resolve(db, text, mode)` (best entity per universe the mode allows, plus candidates and links). `pipeline/test_resolver.py` is the acceptance test.
- Files: `pipeline/build_entities.py`, `resolver.py`, `test_resolver.py`, `links_overrides.csv`, `alias_overrides.csv` (all new), `pipeline/parse_marvel.py` (infobox fix), `progress.md`.
- Checks:
  - Resolver test: pass, 30/30 (10 names × 3 modes). Easy gives only the MCU entity. Normal adds the Fox entity where one exists. Hard adds Earth-616. Tony and Iron Man → Iron Man / Anthony Stark (Earth-616). Logan and Wolverine → Wolverine / James Howlett (Earth-41578, the Fox Wolverine in 7 films) / James Howlett (Earth-616). Doom and Victor von Doom → Doctor Doom / Victor von Doom (Earth-121698) / (Earth-616). Wanda and Scarlet Witch → Scarlet Witch / Wanda Maximoff (Earth-616). Sam Wilson → Captain America / Samuel Wilson (Earth-616). Captain America → MCU Captain America (Sam) in Easy, and Steven Rogers (Earth-616) in Hard.
  - Counts: 137,049 entities. In scope: 128,947 (MCU 8,221, Fox 455, comics 120,271). 262,857 aliases (easy 15,911, normal 1,482, hard 245,464). Links: 1,143 automatic + 19 override `same_as`, and 3,385 `variant_of` (MCU `Name/Variant` → main page). Disambiguation: 554 MCU and 11,923 Marvel pages, 57,206 rows, 35.6k resolved to entities.
  - Coverage: 868/4,104 in-scope MCU main characters are linked to comics (most of the rest are MCU originals or minor), covering 50% of live-action character appearances. 271/389 Fox characters are linked. Top-200 review: MCU 126/150 and Fox 46/50 linked. Every unmatched row has a reviewed `none` or `remove` note. 25 in-scope entities have no alias (names that normalize to nothing).
  - Determinism: two runs give identical entities, aliases and links (hash match). Full run 34 s wall time, including streaming both dumps.
- Decisions / deviations:
  - Universes: `mcu` = mcu.db characters, teams, items and events with at least one live-action appearance (animated-only ones get `mode_min` NULL and no aliases: 4,870 characters). `fox` = marvel.db pages in the 6 Fox film realities plus other characters listed in Fox films. `comics` = everything else in marvel.db. Earth-199999 pages are not entities. They only bridge MCU names to Earth-616 titles (642 links).
  - Alias weight = source weight × (1 + log10(1 + appearances))². For a shared name, the character with the most appearances wins within each universe. One-word alias-field entries are demoted (Peggy Carter's cover name "Wanda").
  - Auto-matching order: Earth-199999 bridge, then `<name> (Earth-616)` through redirects, then multi-word real name, then codename. One-word and sub-page matches need prominence. The wiki sometimes redirects `X (Earth-616)` to a home reality (Gamora → Earth-7528, Bishop → Earth-1191), and those count as the comics entity.
  - **marvel.db parser fix (owner: "Fix it, then merge"):** `parse_marvel.py` looked for the infobox only in a page's first 400 characters, so it skipped big pages such as Peter Parker (Earth-616). It now searches the first 30k characters for an infobox at the start of a line, after optional `}}` or one-line `<!-- -->` comments, and parses that template. marvel.db was rebuilt (47 s).
    - Counts, before → after: pages 269,415 → 270,031 (+616); characters 106,677 → 106,880 (+203); Earth-616 characters 37,876 → 38,003; issues 72,107 → 72,166; appearances 1,692,755 → 1,694,517; realities 4,848 → 4,875; items 3,700 → 3,727; teams 6,976 → 7,008; organizations 5,131 → 5,151; film pages 303 → 307. Redirects unchanged at 81,721. No kind shrank.
    - Now present: Peter Parker (Earth-616) (history 290,584 chars), Henry McCoy (Earth-616) (221,276), Loki Laufeyson (Earth-616) (37,449) and S.H.I.E.L.D. (Earth-616) (organization, 37,030-char page). Appearance links pointing at a redirect: 0.
    - `films.db` rebuilt from the new marvel.db is byte-for-byte the same data (hash match), so it was left as is.
    - The dump-recovery workaround in `build_entities.py` was removed.
    - 33 minor pages still have their infobox mid-line, after a message box, `<br />` or the end of a multi-line comment. The line anchor skips them on purpose, so a template quoted in prose can't match. Among them are Thanos (Earth-199999) and Gamora (Earth-199999), which are bridge-only. Their MCU characters still link through `name_616`.
  - Extra file `pipeline/alias_overrides.csv` (2 rows: "Logan" for the Fox Wolverines, whose pages lack it). The disambiguation parse fit in this phase, so there's no `P03-cont`.
  - **Owner skim:** in `pipeline/links_overrides.csv`, check the 19 `set` rows. Look hardest at Wasp → Hope Pym (Earth-982), Lucas Bishop → Earth-1191 and the Runaways Hernandez → Hayes rows. The 26 `none` rows mean no counterpart found.
- Follow-ups:
  - About 42k character titles in issue appearances are red links (no page). They aren't entities.
  - MCU base titles change when the wiki renames (Steve Rogers → Nomad, Captain America = Sam), so entity titles can drift between dumps. Ids are stable only for the same inputs.
- Next: P04 (Chunker and v1 scope) after the P03 merge. It can use `library.db` entity ids for chunk `entity_ids`.

### 2026-12-20 · P02 · Claude Code
- Done: `pipeline/extract_films.py` builds a new `data/parsed/films.db` from `marvel.db` and `mcu.db` (both opened read-only; neither is changed). It writes `films`, `film_appearances` and `film_plot` for the 13 Fox X-Men and 3 Fox Fantastic Four films, plus `mcu_media_flags(title, kind, series, is_animated, reason)` for every `mcu.db` media row. Rerunnable: it rebuilds `films.db` each time.
- Files: `pipeline/extract_films.py` (new), `progress.md`.
- Checks:
  - Counts: pass. 16 films (13 X-Men, 3 Fantastic Four), 1,209 appearances, 13 plot sections. Roles: 404 locations, 366 other characters, 96 antagonists, 95 supporting, 88 items, 82 featured, 36 races and species, 15 events, 14 vehicles, 13 realities.
  - *Days of Future Past*: pass. Includes `Raven Darkhölme (Earth-10005)` (supporting) and `(Earth-41578)` (other), and `Bolivar Trask (Earth-10005)` (antagonist) and `Bolivar Trask (Trask Industries) (Earth-41578)` (other).
  - *Logan*: pass. Includes `Laura (Earth-17315)` (supporting).
  - *Fantastic Four* (2005): pass. Includes `Victor von Doom (Earth-121698)` (antagonist).
  - Animated flags: pass for 5 of the 6 listed shows. What If…?, I Am Groot, Your Friendly Neighborhood Spider-Man, Eyes of Wakanda and Marvel Zombies are flagged = 1, with all their seasons and episodes. **X-Men '97 has no page in `mcu.db`** (the MCU Wiki doesn't list it as MCU media), so there's nothing to flag and it can't reach Easy through `mcu.db`. Other animated titles found: the three Marvel Zombies specials (stored as `movie`), *Mighty Thor: Battle Royale* (one-shot) and *The Untold Tales of the Eternals* (web series, added by hand). In total, 83 of 900 media are flagged: 5 tv, 13 seasons, 60 episodes, 3 movies, 1 one-shot and 1 web series.
  - Run time: pass. 0.2 s wall time (`time python3 -E -s pipeline/extract_films.py`).
- Decisions / deviations:
  - The output goes in a new `films.db`, so `marvel.db` and `mcu.db` stay untouched. The animated flag is a table there (`mcu_media_flags`), not a new column in `mcu.db`.
  - Extra columns beyond the P02 spec: `films.release_date`, `film_appearances.tags` (template tags such as `mentioned`, `cameo` and `flashonly`, as in `marvel.db` appearances) and `film_plot.ordinal` (section order, for P04's stable keys).
  - `films.reality` is the most common Earth among each film's featured, supporting and antagonist entities. *Days of Future Past*, which spans both timelines, gets `Earth-41578`. First Class, Apocalypse, Dark Phoenix, Deadpool and New Mutants get `Earth-10005`.
  - The animated rule is the wiki's lead sentence ("…is an animated…") or an `Animated …` category on the series or film. Seasons and episodes inherit from their series through the `season` link.
  - **Owner note:** Deadpool, Deadpool 2 and The New Mutants count as Fox X-Men films (current default). The owner can veto that here. The MCU-era *Deadpool & Wolverine* and *The Fantastic Four: First Steps* are excluded; they belong to Easy through `mcu.db`.
- Follow-ups:
  - **Four films have no plot in the wiki:** Deadpool, Deadpool 2, The New Mutants and Fantastic Four (2015) have an empty `Plot` field, so they have appearances but no plot rows. *Dark Phoenix*'s plot is a 456-character trailer blurb.
  - Seven appearance rows resolve through redirects to index or glossary pages: five `(Earth-Unknown)` links now point at `Character Index/Earth-Unknown*`, and two point at `Glossary:` pages. P03 should treat those as unresolved.
  - 98 appearance rows point at titles with no parsed `marvel.db` page (red links or untemplated pages).
  - P04: `marvel.db` also holds non-Fox film and TV pages (for example animated films). Only the 16 films in `films.db` should be tagged `normal`. Make sure the others don't reach `hard` by accident.
- Next: P03 (Entities and aliases) after the P02 merge.

### 2026-12-20 · P01 · Owner + Codex
- Done: pinned Supabase JS 2.120.1. Added browser auth only, a stateless service client and a read-only PostgREST schema check. No schema changes, sign-in UI or Gemini calls.
- Files: `src/auth.ts`, `server/db/service.ts`, their tests, `api/health.ts`, `shared/health.ts`, package files, `tsconfig.json`, `AGENTS.md` and this log.
- Checks: [P01 preview](https://supernerd-8q9th0on6-darshan-jahagirdars-projects.vercel.app/) at `d6f4ffb` passed both criteria. Game HTML with canvas and library link returned HTTP 200. [Health](https://supernerd-8q9th0on6-darshan-jahagirdars-projects.vercel.app/api/health) returned HTTP 200, `{"ok":true,"db":true}` and `no-store`. Local Vercel passed both after increasing the DB timeout from 5 to 12 seconds. Missing config, bad data and upstream errors return 503.
- Checks: build, strict typecheck, lint, 5/5 tests and content stub passed. Existing game bundle warning (544.39 kB, 134.88 kB gzip). No server credentials found in the six built assets. Only `.env.example` tracked.
- Accounts: GitHub confirms public visibility per owner, overriding the private checklist item. P00 is on `origin/main`. Vercel's production alias points to this repo's main commit `e2ce117`. Local, production settings and P01 preview use the same healthy Mumbai Supernerd project (zero public tables). Used its publishable and secret keys under the A16 variable names. Owner chose USD 3/day and entered the Gemini key privately. Presence checked only.
- OAuth: verified Supernerd Dev → Supernerd Web Dev, External / Testing, one tester, both localhost origins, exact Supabase callback and enabled Google provider. Owner confirmed adding the production origin and `openid`, `userinfo.email`, `userinfo.profile`, both provider exceptions off, production Site URL and production + localhost return roots.
- Limits: [Supabase Free](https://supabase.com/pricing) allows 500 MB per DB and pauses after one inactive week. A8.5's 350 MB target still fits. [Vercel Hobby with Fluid compute](https://vercel.com/docs/functions/limitations) allows 300 s, 2 GB / 1 vCPU, 250 MB uncompressed Node functions and 4.5 MB requests. No A16 change needed.
- Decisions / deviations: removed the duplicate all-preview Gemini entry with owner approval. All six settings verified in Production and the P01 branch only. Updated `AGENTS.md` to require explicit permission before Codex uses Computer Use. Production remains on P00 pending owner approval.
- Next: P02 or P06 separately. For P15, scope the new trusted branch's settings and allowlist its exact preview URL once it exists, then test sign-in.

### 2026-12-20 · Git setup + P00 merge · Claude Code (architect)
- Done: committed the `art/ref/` concept images and added the branch-push and merge rule to `AGENTS.md` and `plan-phases.md` (step 6). Connected `origin`, rebased P00 onto GitHub's initial README commit, pushed `phase/P00-repo-and-scaffold`, then fast-forwarded `main` and pushed it (owner OK).
- Checks: the build passes after the rebase, and GitHub's status for `main` shows Vercel = success.
- Decisions: the repo stays **public** (owner, 2026-12-20). No secrets or `data/` are tracked.
- Next: P01. P02 and P06 can run in parallel, each on its own branch off `main`.

### 2026-12-20 · P00 · Codex
- Built the two Vite pages, Three.js placeholder, dev-only `/?viewer=/path.glb`, shared health schema, API, headers and tested `safeText()`. Initialized Git and local LFS for Blender files. Included all five documents and four existing pipeline scripts.
- Checks passed for build, strict typecheck, Vitest (1/1), lint and the content stub. Vite warned about the 544.39 kB game bundle (134.88 kB gzip). Viewer code excluded from production.
- `npx vercel dev --local` served HTTP 200 with CSP on `/`, `/library.html` and `/api/health` (`{"ok":true}`). Chromium passed plain and Meshopt GLBs, orbit, 2 clips, 2 morphs and 2 material sliders (60 fps, 2 draws, 2 triangles on temporary fixtures).
- Git checks passed. No `data/` in status. Only `.env.example` tracked among `.env*`. Verified ignore before creating `.env` with mode 0600. Notified owner. No credential use or Gemini calls.
- Pinned three and @types/three 0.187.0, zod 4.6.7, @dimforge/rapier3d-compat 0.21.0, troika-three-text 0.54.0, @tweenjs/tween.js 25.0.0, three-mesh-bvh 0.10.1, postprocessing 6.39.6, three.quarks 0.18.0, @google/genai 3.12.0 and @vercel/og 1.4.0.
- Pinned Vite 8.4.4, TypeScript 7.1.2, Vitest 5.1.2, happy-dom 21.0.4, @biomejs/biome 2.6.11, @types/node 26.6.12 and Vercel CLI 69.5.1. Tested on Node 24.18.0, npm 11.16.0 and Git LFS 3.8.1.
- Viewer uses emissive intensity for standard GLB materials named Crack or Halo, or numeric `crackLevel` / `haloIntensity` extras. CSP allows WebAssembly for Meshopt and blob images for embedded textures. Existing untracked `art/ref/` left for the art lane.
- Next is P01. Verify remote privacy before pushing and check credentials by presence only.

### 2026-12-20 · Supabase connection verified · Codex orchestration
- The plugin now lists the exact Supernerd dashboard project as `ACTIVE_HEALTHY` in Mumbai. Read-only inspection succeeded with zero tables in `public`. No database changes or write tests.
- Marked the P01 plugin check complete. P00 remains next.

### 2026-12-20 · Supabase connection check · Codex orchestration
- Confirmed the second connection named `supernerd` has database scopes. The active plugin returned permission denied for the dashboard project reference. Database access and region remain unverified.
- Verified the Vercel Site URL and three return URLs in the Supabase dashboard. No remote changes. P00 remains next.

### 2026-12-20 · OAuth handoff audit · Codex orchestration
- Expanded the P01 checklist in `plan-phases.md` with Google web client, scopes, callback, provider switches and return URLs. P15 checks the preview session and handle. Owner-reported setup still needs verification.
- The Supabase plugin still does not list Supernerd. No account changes. Next: P00.

### 2026-12-20 · Owner-approved setup documentation · Codex orchestration
- Updated `architecture.md` (D21–D22), `plan-phases.md` and this board for one Supabase project, the private key handoff and promotional credit checks.
- Verified Supernerd's ₹750 monthly cap in AI Studio. Checked the docs for outdated two-project and prepayment instructions. No Gemini request, credential changes or local env creation.
- Next: P00 in a new session. P01 verifies wiring. P05 verifies promotional credit usage before batching.

### 2026-12-20 · Gemini Prepay active · Codex orchestration
- Verified eligible promotional credits, a positive prepaid balance and auto-reload off. No project spend cap was set. Shared billing can draw on prepaid funds after eligible credits run out. No billing settings changed or model requests made.
- Next: P00. Actual credit deduction remains untested.

### 2026-12-20 · Gemini billing review · Codex orchestration
- Verified the Supernerd AI Studio project is on Free tier. Google Developer Program Cloud credits are eligible for Gemini with an active Prepay balance on the matching billing account. Confirm the local minimum in AI Studio before funding.
- No credit claims, billing changes, purchases or API calls. P00 remains next.

### 2026-12-20 · Account setup update · Codex orchestration
- Owner reports account prep complete except the Gemini API key. Sign-in and deployment wiring have not been tested. The plugin still does not list Supernerd.
- No credentials or remote settings changed. P00 remains next and needs no Gemini key.

### 2026-12-20 · Single Supabase project · Codex orchestration
- Owner confirmed one shared Supabase project. The architecture and phase documents still describe separate dev and prod projects. Follow the owner decision in Status.
- Plugin access to Supernerd is still unverified. No remote settings changed. P00 remains next.

### 2026-12-20 · Account preparation · Codex orchestration
- Owner reported GitHub repo `supernerd`, Vercel URL https://supernerd-alpha.vercel.app and Supabase `supernerd`. Dev/prod split and deployment wiring unverified.
- Supabase plugin installed but the current connection cannot see Supernerd. Authorize the correct organization and verify project access. Google sign-in configuration and testing remain pending.
- No service settings changed. P00 remains next, followed by P01.

### 2026-12-20 · Revised docs and concept review · Codex
- Read the updated decisions, phase dependencies and both gate and hall concepts. No build phase started.
- Follow-ups: For P23★, draw biases that E1–E7 can support and preserve Candela's hint when skipping the gates. Measure debate cost separately from the full run. P26 still says the boss walks in, while GD-14 and P11 specify re-forming from stone dust.
- Next: P00 (Codex). P02 (Claude Code) can proceed in parallel.

### 2026-12-20 · Codex review applied + owner decisions · Claude Code (architect)
- Done: checked Codex's pre-build review. **All 7 findings were valid**, and the docs are fixed:
  1. **Scoring loophole:** an ego floor of 15 until a rotating callout (GD-10, D19).
  2. **Randomisation:** topics guarantee 2 *different* rotating-bias chances, including Candela's hinted one (GD-9, GD-7).
  3. **The boss can't move:** he stays **seated all game**, with a minimal rig (one arm, the hand, the head), telekinesis for everything else, and he re-forms from stone dust on his return (GD-8, GD-12–14, A5.6, A12, D11 revised).
  4. **Cost:** ~32 calls per full run, ~$0.20 text and ~$0.37 with voice (A18); measured in P23★.
  5. **Storage:** ≤ 60k chunks, measured with indexes, 512-dim fallback (A8.5, P04, P05).
  6. **Cross-mode evidence:** the judge gets an unfiltered verification set; the boss stays mode-filtered (A1.3, A7.1).
  7. **Playtest cards:** the S1–S4 Easy cards moved into P19a.
- **The phase plan is restructured (D20):** P23★ is now an **early playtest on greybox** (placeholder boss, E1–E7, real AI and scoring) *before* the gates and the final art. P07b, P08, P09a/b and P11 are gated on its sign-off. Easy content is split into P19a/b/c. P07a now includes a placeholder boss with the real morph and uniform interface.
- Owner decisions:
  - Audience: **no age gate** in v1 (GD-3, D18).
  - A rotating callout is **mandatory to win in v1**; revisit after real players.
  - Seated boss approved.
- **Risk accepted by the owner:** the Gemini API terms (effective 2026-03-23) require users to be 18+ and bar services likely accessed by under-18s. A possible consequence is key or billing suspension. Recorded in A20.
- Also: the concept images were copied to `art/ref/concept_01_gate.webp` and `concept_02_hall.webp` (Codex asked for them).
- Next: **P00** (Codex). P02 (Claude Code) in parallel.

### 2026-12-20 · Pre-build document review · Codex
- Done: Reviewed the design, architecture and phase plan at the owner's request. Only this progress file changed. No phase started or design changes approved.
- Checks: GD-10 allows 90 base damage + 10 core damage without a rotating callout. With R1/R2/R3 active, E1–E5 satisfy the two-topic rule via R2 alone, so a hint for R1 or R3 can miss every topic.
- Owner follow-up: Clarify intended ages before committing to Gemini. [Google's API terms](https://ai.google.dev/gemini-api/terms#age-requirements) restrict apps directed at or likely to be accessed by under-18s.
- Engineering follow-ups: Reconcile GD-4 with A7.1 on player citations, protect curated references from changed text at the same ordinal, and measure model calls and indexed storage early. Plan boss movement before P08 and real Easy cards before P23 (currently P21 in wave 7).
- Next: P00 (Codex) and P02 (Claude Code). Review findings do not block scaffolding.

### 2026-12-20 · Owner decisions on the open questions · Claude Code (architect)
- Decisions (owner):
  - **No spoiler warnings** (GD-3, D17).
  - Freeing the Sage = a light shot behind the doors.
  - **The player takes the throne in proper 3D**, and winners return seated on it (GD-13 beat 8, GD-14, A5.1 `ON_THRONE`).
  - Daily budget $3. Git LFS. Supabase in Mumbai.
  - **Open source first** for physics, controllers and VFX (A1.9, A4.1, D16).
- Doc changes:
  - GSAP replaced by AnimationMixer + tween.js.
  - Added Rapier `KinematicCharacterController`, three-mesh-bvh, postprocessing and three.quarks.
  - Avatar gets `sit` and `seated_idle` clips; greybox gets `anchor_throne_seat`.
  - P12, P24, P26 and P29 updated.
- Still open: STT default `en-IN` (in use).
- Next: P00 and P02.

### 2026-12-20 · Design lock + docs · Claude Code (architect)
- Done:
  - Every design decision locked with the owner, including the boss bible.
  - Wrote `game-design.md`, `architecture.md`, `plan-phases.md`, `AGENTS.md` and this file.
- Decisions:
  - Desktop browser, three.js, third person.
  - Voice-first with engraved text and a typing fallback, built text-first.
  - Three modes: Easy is the MCU (movies + live-action series), Normal adds the Fox X-Men and FF films, Hard adds the comics. All open from the start. Super Nerd for every mode; Hard adds the Ultimate badge.
  - Gatekeepers Lauda, Tersa, Candela.
  - PG-13.
  - Mjolnir and Stormbreaker sealed under glass.
  - Astra designs the finale action.
- Deviations: embeddings switched from "Ollama locally" to **gemini-embedding-001**, because runtime queries need the same model (A19 D7).
- Open, with defaults in use: GD-16 and A21 (resolved in the entry above).
- Also changed: `idleCompaction` set to false in `~/.claude/settings.json` (the session had been compacted on resume after an idle gap).
- Next: P00 (Codex) and P02 (Claude Code) in parallel. Then P06 once P00 is done.

### 2026-12-19 · Library groundwork · Claude Code
- Done:
  - Downloaded both Fandom dumps and checked them (no DOCTYPE/ENTITY, CRC OK).
  - Wrote stdlib parsers producing `marvel.db` and `mcu.db`.
  - Fixed reality naming (`616` → `Earth-616`) and redirect-link resolution.
  - Wrote `topup.py` and applied the MCU patch (Doomsday content now in).
- Files: `pipeline/wikitext.py`, `parse_marvel.py`, `parse_mcu.py`, `topup.py`.
- Checks:
  - The 0-remaining-redirect check passed.
  - Spot checks (Steve Rogers 616 = 5,701 appearances; Avengers Vol 1 4 parses) passed.
  - Run times: ~45 s for marvel.db, ~6 s for mcu.db.
- Follow-ups (now P02–P05): Fox films, entities and aliases, disambiguation pages, chunking, embeddings. The comics top-up goes just before launch (P30).
