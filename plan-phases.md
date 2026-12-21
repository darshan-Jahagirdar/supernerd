# Supernerd: Build Phases

> **One phase = one session.** Each phase is sized to fit in one session's context, as long as the session reads **only** what the phase lists.
> What to build is in `game-design.md` (GD-x) and `architecture.md` (Ax). This file is the order and the scope of each step.
> Status lives in `progress.md`, never here.

---

## How to run a phase (every session, every agent)

1. **Read** `AGENTS.md`, then `progress.md` (the status block and the last 3 log entries), then **your phase below**.
2. **Read only** the doc sections and files your phase lists. Look up code with targeted searches, not whole-folder reads. **Never open anything in `data/` as text**; query the SQLite DBs.
3. **Build only** what your phase says. Anything else you notice goes in the progress log as a follow-up.
4. **Check** every item under "Done when". If something can't be met, say so in the log; never claim it.
5. **Log:** update `progress.md` (the phase board and a new log entry from its template).
6. **Git:**
   - Start from the latest `main` (`git switch main && git pull`, then `git switch -c phase/Pxx-<slug>`).
   - Commit at the end of the phase, then **push the branch**: `git push -u origin phase/Pxx-<slug>`. Vercel builds a preview for it.
   - **Never push or merge to `main` yourself.** The owner checks the preview and the log, then says "merge Pxx". Only then is the branch merged into `main` and pushed, which deploys production.

**If a phase turns out bigger than it looks** (you need sections it doesn't list, or more than ~12 files are changing):
- Stop at a clean, working point and commit.
- Log what's done and what's left as `Pxx-cont`.
- The next session picks it up. Never rush to squeeze it in.

**Owners:**
- **Codex:** game and server code.
- **Astra:** Codex driving Blender through Blender MCP.
- **Claude Code:** data pipeline, content, reviews.
- **You:** the owner. Accounts, payments, approvals, playtests.

**Lanes** (parallel sessions must be in different lanes, A3):
- **Code:** `src/ server/ api/ shared/ scripts/ migrations 2xx`
- **Data:** `pipeline/ migrations 1xx data/`
- **Content:** `content/ evals/`
- **Art:** `art/ public/assets/ public/audio/`

---

## Map

```
FOUNDATION   P00 ─► P01
DATA         P02 ─► P03 ─► P04 ─► P05
ART          P06 ─► P07a ─► P10   ┊ after P23★: P07b · P08 · P09a ─► P09b ─► P11
CODE         P12 ─► P14        P15 ─► P16 ─► P17a ─► P17b ─► P13
CONTENT      P18 ─► P19a ─► P19b ─► P19c ─► P20a ─► P20b ─► P21
INTEGRATION  P23★ (early playtest on greybox) ─► P22 ─► P24 ─► P25a ─► P25b ─► P26 ─► P27
SHIP         P28 ─► P29 ─► P30
★ = the owner plays it and signs off. Final art (P07b, P08, P09a/b, P11) does not start until P23★ is signed off (D20).
```

### Suggested order (three lanes can run side by side; each wave is roughly a few days)
| Wave | Code lane (Codex) | Data/Content lane (Claude Code) | Art lane (Astra) |
|---|---|---|---|
| 1 | P00 → P01 | P02 | P06 (after P00) |
| 2 | P12 | P03 | P07a (incl. placeholder statue) |
| 3 | P15 → P16 | P04 | P10 |
| 4 | P14 | P05 → P18 | — (wait for P23★) |
| 5 | P13 | P19a, then P17a → P17b (Claude Code) | — |
| 6 | **P23★ early playtest** | P19b → P19c | — |
| 7 | P22 | P20a → P20b | P07b, P08, P09a → P09b |
| 8 | (P24 waits for P11 + P21) | P21 (after P11) | P11 |
| 9 | P24 → P25a → P25b → P26 → P27 | P29 (review, after P27) | P28 (assets) |
| 10 | P28 → P30 (P30 waits for P29) | — | — |

---

## FOUNDATION

### P00: Repo and scaffold
- **Owner:** Codex · **Lane:** code · **Depends on:** nothing
- **Read:** AGENTS.md · progress.md · A3 · A4 · A14 (1, 2, 6) · A16
- **Build:**
  - `git init`, plus `.gitignore` (`data/`, `node_modules/`, `dist/`, `.env*` followed by `!/.env.example`, `.vercel/`, `*.blend1`) and `.gitattributes` (Git LFS for `*.blend`).
  - Vite multi-page TypeScript (strict): `index.html` → `src/game/main.ts` (a three.js canvas showing a placeholder scene) and `library.html` → `src/library/main.ts`.
  - A **dev asset viewer** at `/?viewer=<path-to-glb>`:
    - Orbit camera, stats overlay (fps, draw calls, triangles).
    - Sliders for every morph target and for named material uniforms (`crackLevel`, halo intensity).
    - Plays every animation clip in the file.
    - The art lane uses it, so art never touches `src/`.
  - `api/health.ts` → `{ok:true}`; `vercel.json` with the CSP and headers baseline (A14.6).
  - `shared/` set up with zod; `src/ui/safeText.ts` plus a unit test.
  - npm scripts: `dev`, `build`, `typecheck`, `lint`, `test` (vitest), `content:check` (a stub that exits 0 for now).
  - Commit a root `.env.example` with every variable in A16 and blank secrets, including `GEMINI_API_KEY=`. Verify `git check-ignore -q .env` succeeds, then copy the template to the root `.env` only if absent. Never overwrite a local file.
  - Tell the owner when the ignored `.env` is ready for private key entry. Finish P00 without waiting for credentials or making Gemini requests.
  - Pin the latest stable versions, and list them in the progress log.
  - The first commit includes the existing `pipeline/` and the five docs.
- **Done when:**
  - `npm run build`, `npm run typecheck` and `npm test` pass.
  - `vercel dev` serves `/`, `/library.html` and `/api/health`.
  - The viewer loads a sample `.glb`.
  - `git status` shows nothing from `data/`.
  - `git ls-files -- '.env*'` lists only `.env.example`. The local `.env` exists and is ignored.
- **Not in this phase:** Supabase, auth, any game logic.

### P01: Accounts and wiring
- **Owner:** You + Codex · **Lane:** code · **Depends on:** P00
- **Read:** AGENTS.md · progress.md · A13 · A14 (1) · A16
- **You (checklist, then log it as done):**
  - [ ] Verify the existing `darshan-Jahagirdar/supernerd` GitHub repo is private and P00 is pushed.
  - [x] One shared Supabase project, **Supernerd** (D21).
  - [x] Confirmed Mumbai (`ap-south-1`) and verified Supabase plugin access to Supernerd with a read-only table listing.
  - [x] Google OAuth provider and redirect URLs configured per owner. Test sign-in in P15.
  - [ ] Check the existing [Google OAuth configuration](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) without displaying credentials:
    - Google Auth Platform: check the **Supernerd Dev** web client, External audience, tester access while in Testing, and the `openid`, `userinfo.email` and `userinfo.profile` scopes.
    - Check authorized JavaScript origins for each environment in use (`http://localhost:5173`, `http://localhost:3000`, `https://supernerd-alpha.vercel.app`). The authorized redirect URI must match the exact callback shown in Supabase's Google provider settings, normally `https://<project-ref>.supabase.co/auth/v1/callback`.
    - Supabase → Authentication → Sign In / Providers → Google: enabled. **Skip nonce checks** off. **Allow users without an email** off. Keep the Google client secret in the provider settings, outside the repository and app environment files.
    - Supabase → Authentication → URL Configuration: verify the production Site URL and allowed return URLs in A16, including the exact preview URL used for P15.
  - [ ] Verify the Vercel project at `https://supernerd-alpha.vercel.app` is linked to the repo and trusted previews use the same Supabase project.
  - [x] Gemini Tier 1 Prepay activated, auto-reload off, ₹750 monthly cap verified (D22). No additional prepayment planned.
  - [ ] Owner enters the replacement `GEMINI_API_KEY` in the ignored root `.env` from P00 and Vercel server settings. Complete the other A16 variables. Verify presence without displaying secrets. No Gemini call needed here.
- **Codex:**
  - Supabase JS client in `src/` (auth only).
  - A service client in `server/db/`.
  - `/api/health` also checks the DB connection.
  - Re-check the current free-tier limits (Supabase DB size and pausing, Vercel function limits) and log any change from A8.5/A16.
- **Done when:** the preview deploy URL serves the game page, and `/api/health` → `{ok:true, db:true}` on preview.
- **Not in this phase:** schema, sign-in UI.

---

## DATA (Claude Code, Python 3.9 stdlib, run as `python3 -E -s pipeline/<script>.py` from the repo root)

### P02: Films and series extraction
- **Lane:** data · **Depends on:** nothing (the DBs exist)
- **Read:** AGENTS.md · progress.md · A8.1 · A8.2 · `pipeline/wikitext.py` · `pipeline/parse_marvel.py` (for patterns only)
- **Build:** `pipeline/extract_films.py`:
  - From the `marvel.db` `pages` rows with `kind='film'`, for the Fox **X-Men** films (X-Men 2000 → Dark Phoenix 2019, X-Men Origins: Wolverine, The Wolverine, Logan, Deadpool 1–2, The New Mutants) and the **Fantastic Four** films (2005, 2007, 2015):
    - `films(title, year, franchise, reality)`
    - `film_appearances(film, entity, role)`
    - `film_plot(film, section, text)`
  - In `mcu.db`, flag animated media (`is_animated`): What If…?, X-Men '97, I Am Groot, Your Friendly Neighborhood Spider-Man, Eyes of Wakanda, Marvel Zombies, and any other animated titles found.
  - **Note for the owner:** the Deadpool films and The New Mutants are included as part of the Fox X-Men films. The owner can veto that in the log.
- **Done when:**
  - Counts are reported.
  - Spot checks pass:
    - *Days of Future Past* appearances include Mystique and Bolivar Trask.
    - *Logan* includes Laura.
    - *Fantastic Four* (2005) includes Victor von Doom.
  - The animated flags are correct for every listed show.
  - Run time is logged.
- **Not in this phase:** entities, chunking.

### P03: Entities and aliases
- **Lane:** data · **Depends on:** P02
- **Read:** AGENTS.md · progress.md · A8.2 (2) · A9 (library tables) · `pipeline/wikitext.py`
- **Build:** `pipeline/build_entities.py` → a new `data/parsed/library.db`:
  - `entities`.
  - `aliases`, from:
    - redirects in both wikis;
    - **disambiguation pages** (streamed from the dump; they map a name to its candidates);
    - character names, real names and alias fields.
  - `entity_links`: MCU ↔ comics ↔ Fox, auto-matched by real name and reality.
  - Export `data/review/links_top200.csv`, the top 200 characters by appearances.
  - Write the first pass of `pipeline/links_overrides.csv` (committed) fixing those; the owner skims it.
- **Done when:** a resolver test resolves these to the right entity per mode (Easy → the MCU entity; Hard → also Earth-616): "Tony", "Iron Man", "Logan", "Wolverine", "Doom", "Victor von Doom", "Wanda", "Scarlet Witch", "Sam Wilson", "Captain America" (mode-aware: Sam in recent MCU, Steve in comics). Coverage is reported.
- **Not in this phase:** chunks. *If disambiguation parsing gets big, stop after aliases from redirects and names, and log `P03-cont`.*

### P04: Chunker and v1 scope
- **Lane:** data · **Depends on:** P03
- **Read:** AGENTS.md · progress.md · A8.1–A8.5 · GD-10 (only the Hard topic table, for which issues must be in scope)
- **Build:** `pipeline/chunk.py` → `data/chunks/*.jsonl`, chunked per A8.2 (3) with stable keys:
  - **Easy:** all MCU movies, live-action series and episodes, plus MCU character bios.
  - **Normal:** the Fox films (P02) plus the Fox-reality character pages.
  - **Hard:** the top ~2,000 comics characters' History sections, every issue cited in GD-10's Hard table, and the event pages for those stories.
  - A size report: chunks, tokens and estimated MB per mode. Trim the scope until it fits **≤ 60k chunks** and an estimated **≤ 300 MB including index overhead** (A8.5).
- **Done when:**
  - The report is within budget.
  - 10 random chunks per mode are inspected: clean text, no markup, the right `mode_min`.
  - Two runs produce identical keys (diff = 0).
- **Not in this phase:** embeddings, Supabase.

### P05: Embed and load
- **Lane:** data · **Depends on:** P04, P01 (shared Supabase project and Gemini key)
- **Read:** AGENTS.md · progress.md · A8.3 · A8.5 · A9 (library) · A16
- **Build:**
  - `supabase/migrations/101_library_schema.sql`:
    - The tables from A9, with pgvector `halfvec(768)` and `tsvector`.
    - HNSW and GIN indexes.
    - The `match_chunks` function per A8.3.
  - `pipeline/embed.py`:
    - Read `GEMINI_API_KEY` from the process environment. Ensure the local launcher loads it from the ignored `.env` without exposing it in command arguments or logs. Use `urllib` for requests.
    - Estimate the full job against remaining promotional credits and monthly cap (A16). Run one small embedding request first. Wait for settled billing to confirm promotional usage and unchanged Prepay funds before batching. If unclear, save progress and log the pending check.
    - Resumable, with a cache in `data/embeddings/`.
    - Rate-limited, with a running cost tally.
  - `pipeline/load.py`: export CSV/SQL and load the shared Supabase library without resetting existing data.
- **Done when:**
  - The shared DB size is within budget, **measured with `pg_database_size` including indexes** (A8.5). If it's over, apply the A8.5 fallback and log it.
  - **Six smoke queries** (2 per mode) return relevant chunks in the right mode. Example: Easy, "Why did Bucky kill Tony's parents" → MCU chunks only, **zero** comics chunks.
  - Embedding spend is logged.
- **Not in this phase:** API code, content.

---

## ART (Astra in Codex, via Blender MCP; conventions in A12)

### P06: Art pipeline test
- **Lane:** art · **Depends on:** P00 (viewer)
- **Read:** AGENTS.md · progress.md · A12 · A5.2 · A5.3 · GD-7 (the faces) · the concept images in `art/ref/`
- **Build:**
  - Choose the image-to-3D tool (log its free tier and the licence of its output).
  - Make **one gatekeeper stone face**, **Captain America's shield** (with the dusty and cracked treatment) and **one gothic arch**, following A12.
  - Export GLB with KTX2 textures and meshopt compression.
- **Done when:**
  - All three show in the viewer.
  - Triangles, file sizes and fps (all three on screen, M5 Air, High) are logged at 60 fps.
  - The conventions are either confirmed, or amendments are proposed in the log. **The owner approves before P07a.**
- **Not in this phase:** the full environment.

### P07a: Environment greybox
- **Lane:** art · **Depends on:** P06 (approved)
- **Read:** AGENTS.md · progress.md · A12 · GD-5 · GD-11 (room layout only) · concept images
- **Build:** a greybox of the whole map, named per A12:
  - The bridge.
  - The facade with 3 face anchors and the doors.
  - The hall, with **16 souvenir anchors** and **2 relic pedestals**.
  - The throne dais, with `anchor_throne_seat` where the player sits after winning.
  - `anchor_engrave_*` surfaces.
  - `col_*` colliders.
  - `trig_*` trigger volumes (gate, hall entry, throne).
  - **A placeholder God of Comics** for the P23★ playtest (`public/assets/boss/placeholder.glb`). A blocky seated figure, but with the **real interface**:
    - eyelid morph targets (closed → open → wide);
    - a `smirk` morph;
    - a separate halo mesh;
    - a material exposing the `crackLevel` uniform.
  - Same node names as the final statue (P08), so the swap is a drop-in.
- **Done when:**
  - `public/assets/world/greybox.glb` is delivered and logged with the full list of anchors and triggers, and you can walk it in the viewer.
  - The placeholder boss's morphs and uniforms work in the viewer's sliders.

### P07b: Environment final art
- **Lane:** art · **Depends on:** P07a, **P23★ signed off**
- **Read:** AGENTS.md · progress.md · A12 · A5.2
- **Build:** replace the greybox with final architecture: trim sheets, the gothic facade, the white-and-gold hall, the throne, and baked lightmaps. **Same node names and anchors.**
- **Done when:** final GLBs are within the A12 budgets, sizes are logged, and the viewer walk-through holds 60 fps.

### P08: The God of Comics statue
- **Lane:** art · **Depends on:** P06, **P23★ signed off**
- **Read:** AGENTS.md · progress.md · A12 (boss) · A5.6 · GD-8 · GD-13 · `art/ref/concept_02_hall.webp`
- **Build:**
  - A giant **seated** meditating statue, sculpted via image-to-3D and cleaned up.
  - **The minimal rig:** bones only for one arm, the hand and fingers, and the head and neck. Test poses: the Gauntlet raise, the snap, a head turn. No legs or standing.
  - Eyelids (separate meshes or morph targets, with a "wide" range).
  - The halo as a separate emissive mesh.
  - A crack-mask growth texture.
  - A `smirk` morph target.
  - Scaled to the throne dais from P07a.
- **Done when:** under 150k tris; the viewer sliders show eyelids closed → open → wide, crack levels 0–4, halo flicker and smirk; and the test pose clips play. Node names match the P07a placeholder.

### P09a: Souvenirs, batch 1 + relics
- **Lane:** art · **Depends on:** P06, P07a (anchors), **P23★ signed off**
- **Read:** AGENTS.md · progress.md · A12 · GD-11
- **Build:**
  - S1–S8.
  - **Mjolnir** and **Stormbreaker**, with their **glass cases** (the glass must be able to animate open).
  - The treatments for these items (dust, cracks).
- **Done when:** each item is ≤ 15k tris, and they're placed on their anchors in a test scene and logged.

### P09b: Souvenirs, batch 2 + treatments
- **Lane:** art · **Depends on:** P09a
- **Read:** AGENTS.md · progress.md · A12 · GD-11
- **Build:** S9–S16 plus the treatment props: the veil (Phoenix), the cage (Nullifier), the shrine (Doom), the wall-facing mount (Cerebro), the corner pile (FF badge).
- **Done when:** same as P09a, and the total size of all souvenirs is logged. *Cut list (GD-11) if over budget.*

### P10: Player avatar
- **Lane:** art · **Depends on:** P06
- **Read:** AGENTS.md · progress.md · A12 (avatar) · concept images
- **Build:**
  - A CC0 base humanoid restyled to the concept: dark bomber jacket, crossbody bag with a shield patch and a crescent patch, cargo pants, sneakers.
  - Mixamo clips named `idle`, `walk`, `run`, `inspect`, `talk`, `lift`, `sit`, `seated_idle`.
- **Done when:** ≤ 40k tris, every clip plays in the viewer, and the licence is logged in `art/LICENSES.md`.

### P11: Counter-round and finale choreography
- **Lane:** art · **Depends on:** P08, P09b
- **Read:** AGENTS.md · progress.md · GD-12 · GD-13 · A5.6 · A12
- **Build:**
  - `art/choreography/finale.md`: shot list, timings, camera paths, the telekinesis path for each attack souvenir, and a VFX list for code (lightning, glass straining against his telekinesis then opening for the player, the failed snap, the halo dying, the doors opening). It also covers **the boss re-forming from stone dust** for the return event (GD-14).
  - **The boss stays seated in every shot.** His only motion is the minimal rig (arm, hand, head) plus telekinesis (D11).
  - `public/assets/cinematics/cinematics.glb`: camera and path animations on empties, plus the boss's arm, hand and head clips, all named per shot.
- **Done when:**
  - The owner approves the storyboard.
  - Every GD-13 beat is present.
  - The list of attack souvenirs is final; P21 writes counters for exactly these.

---

## CODE (Codex)

### P12: Engine core
- **Lane:** code · **Depends on:** P00 (P07a's greybox if it exists, otherwise primitives with the same names)
- **Read:** AGENTS.md · progress.md · A4.1 · A5.1–A5.4 · A5.7 · A12 (naming only)
- **Build** (use the A4.1 libraries; don't hand-roll physics or collision):
  - Renderer, loop and quality toggle, with bloom and fog via `postprocessing`.
  - The loader (GLTF + meshopt + KTX2).
  - A Rapier world built from the `col_*` meshes.
  - **Rapier's `KinematicCharacterController`** (a capsule avatar if P10 isn't ready).
  - The third-person camera rig: follow, wall collision via `three-mesh-bvh` raycasts, a "debate lock" mode, and hooks for shots.
  - Pointer-lock input.
  - The client flow state machine (stubbed stages).
  - The desktop gate (A5.4) and the stats overlay.
- **Done when:**
  - You can walk bridge → facade → hall on the greybox at 60 fps on the Air.
  - The camera never clips through walls.
  - A narrow viewport shows the desktop gate.
  - Flow transitions have unit tests.

### P14: Engraving, dialogue and reactions
- **Lane:** code · **Depends on:** P12
- **Read:** AGENTS.md · progress.md · A5.5 · A5.6 · A6 (the `Line` and `bossState` shapes) · GD-6 · GD-8 (the reaction table)
- **Build:**
  - The troika engraving system on `anchor_engrave_*` (carve shader, gold edge, fade, line cap).
  - Subtitles overlay and the typing line (T).
  - A dialogue queue that plays `Line[]`, with static audio playback.
  - The **boss reaction controller** and the **gate-face controller**, driven by events.
  - `?mock=debate` and `?mock=gate` scripts that cycle through every reaction.
- **Done when:** the mock scripts show every reaction and every engraving surface at 60 fps, and all text goes through `safeText()`.

### P15: App schema, auth and caps
- **Lane:** code · **Depends on:** P01
- **Read:** AGENTS.md · progress.md · A6 (`me`, `handle`, the shapes) · A9 (app) · A13 · A14
- **Build:**
  - `supabase/migrations/201_app_schema.sql` with RLS deny-all.
  - Google sign-in on the title screen, plus the handle flow.
  - `server/auth` (JWT verification) and `server/limits` (usage, rate limit, spend check).
  - `/api/me` and `/api/me/handle`.
  - **`shared/api.ts`: zod contracts for every endpoint in A6**, including the ones not built yet.
- **Done when:**
  - Google sign-in returns to the trusted preview that initiated it. Verify the session via `/api/me` and confirm the chosen handle is saved and unique.
  - `/api/me` returns the caps.
  - Limits have unit tests.
  - A query with the anon key cannot read any table.

### P16: Run engine (no AI yet)
- **Lane:** code · **Depends on:** P15
- **Read:** AGENTS.md · progress.md · A6 (run endpoints) · A7.1 (steps 1, 2, 5, 7, 10) · A10 (to create the schema) · GD-5 · GD-9 (selection rules) · GD-10 (scoring) · GD-11 (cards) · GD-12
- **Build:**
  - `shared/content-schema.ts` (the zod schemas for every A10 file) and minimal **fixture** content files so the engine runs.
  - `server/run`:
    - Start, with secret selection: biases, topics, challenges, counters, the hint.
    - The stage machine.
    - `scoring.ts` (pure, config-driven).
    - Idempotent turns.
    - Inspect and cards held.
    - The counter round.
  - A `MockJudge` and `MockPersona` behind the same interfaces the real AI will use.
  - `content:check` made real (schema validation and cross-references).
- **Done when:** vitest covers:
  - The scoring examples: core +10, rotating +25, once each; heal +5 / +3; the 0 → win boundary.
  - **The ego floor:** a flawless run with only core callouts ends at ego 15 and loses. One rotating callout removes the floor (GD-10).
  - Selection: 2 *different* active rotating biases get linked-topic chances, one is always Candela's hinted bias, and the mode filter holds (GD-9). Property-test it across 1,000 seeded runs.
  - `seq` idempotency.
  - Counter-round hits (3 → thrown out).
  - A scripted mock run through the API reaching both **win** and **thrown out**.

### P17a: Gemini client, retrieval and cost
- **Owner:** Claude Code (reassigned from Codex by the owner, 2026-12-20) · **Lane:** code · **Depends on:** P16, P05 (including the promotional credit check)
- **Read:** AGENTS.md · progress.md · A7.1 (step 3 only) · A7.2 · A7.4 · A8.3 · A8.4 · A8.6 · A10 (`config.json` only) · A16 (Gemini billing)
- **Build:**
  - `server/ai/gemini.ts`: model tiers from config (verify the current model IDs and prices on the pricing page, and write them to config and the log), 15 s timeouts, one retry, usage → `cost_usd`.
  - `server/library`: alias resolution, query embedding, `match_chunks`, evidence packs, citation mapping.
  - **Two retrieval sets:** mode-filtered for the persona, and an unfiltered **judge verification** set (A7.1 step 3).
  - `spend_daily` and the kill switch.
- **Done when:**
  - Retrieval returns mode-correct snippets for the P05 smoke queries through the server code.
  - Citations render with labels and URLs.
  - The kill switch trips in a test with a tiny budget.

### P17b: Judge and persona
- **Owner:** Claude Code (reassigned from Codex by the owner, 2026-12-20) · **Lane:** code · **Depends on:** P17a, P18
- **Read:** AGENTS.md · progress.md · A7.1 · A7.3 · A10 (boss, gatekeepers, biases) · GD-10 (rubric) · `evals/` format
- **Build:**
  - Prompt builders (with data blocks), the judge (schema), the persona (schema), the output check.
  - Replace the mocks with the real AI behind the same interfaces.
  - `npm run eval:judge` and `npm run eval:inject`. Add ≥ 15 injection cases.
- **Done when:**
  - `eval:judge` ≥ 85% within band on P18's golden set.
  - `eval:inject` has 0 secret leaks and 0 score abuse.
  - A scripted API debate with the real AI gives cited, in-character replies under 45 words.
  - Cost per turn is logged.

### P13: Interaction and evidence cards
- **Lane:** code · **Depends on:** P12, P16
- **Read:** AGENTS.md · progress.md · A5.3 (placements) · A6 (`inspect`) · GD-11
- **Build:**
  - Proximity prompts and the inspect panel (blurb).
  - The card hand UI: 4 slots, swap.
  - Placements and treatments from `content/souvenirs.json`.
  - Calls to `/api/run/inspect`; relic presses play their line.
- **Done when:**
  - Every anchor can be inspected.
  - Swapping works.
  - The server rejects a 5th card without a drop.
  - The treatments match the JSON.

---

## CONTENT (Claude Code writes, You review; schema in `shared/content-schema.ts`)

### P18: Characters
- **Lane:** content · **Depends on:** P16 (the schema)
- **Read:** AGENTS.md · progress.md · GD-2 · GD-3 · GD-7 · GD-8 · GD-9 · A10
- **Build:**
  - `boss.json`: the persona prompt, voice guide, key lines, and every reaction line pool, ≥ 8 lines per pool.
  - `gatekeepers.json`: Lauda, Tersa, Candela.
  - `biases.json`: 3 core + 13 rotating, with tells and callouts per mode.
  - `lines.json`: every static line.
  - `voices.json`: candidate voices, marked "verify in P25b".
  - **`evals/judge/golden.jsonl`:** ≥ 40 graded player answers across all three modes (strong, weak, dumb, callout, fake callout).
- **Done when:** `content:check` passes, and the owner has reviewed the persona and the key lines (approval logged).

### P19a: Easy topics, part 1, plus the playtest cards
- **Lane:** content · **Depends on:** P05, P18
- **Read:** AGENTS.md · progress.md · GD-4 · GD-9 (selection rules) · GD-10 (the Easy table, scoring spirit) · GD-11 (S1–S4) · A8.4 · A10 (topics, souvenirs)
- **Build:**
  - `topics/easy.json`, **E1–E7**:
    - Stance plus rationale, and both sides' best case.
    - **Evidence chunk keys found by querying the shared library's `match_chunks`.**
    - Linked biases and strong/dumb markers.
  - **The Easy cards for S1–S4** (shield, Mark I helmet, Gauntlet, scepter) in `souvenirs.json`, so the P23★ playtest has real cards.
  - The topics must cover **at least 2 different rotating biases**, so the playtest's selection rules can be satisfied.
- **Done when:** `content:check` passes, including the chunk keys, and the owner has spot-reviewed 3 topics.

### P19b: Easy topics, part 2, plus the remaining Easy cards
- **Lane:** content · **Depends on:** P19a
- **Read:** AGENTS.md · progress.md · GD-10 (the Easy table) · GD-11 · A8.4 · A10 (topics, souvenirs)
- **Build:**
  - E8–E14. E12 (Doomsday) is built **only** from library chunks.
  - Easy cards for S5–S16.
- **Done when:** `content:check` passes, including the chunk keys.

### P19c: Easy gate challenges
- **Lane:** content · **Depends on:** P19b
- **Read:** AGENTS.md · progress.md · GD-7 · A10 (challenges)
- **Build:** for Easy:
  - Lauda: ≥ 10 claim triples, each fake flagged with the reason it's false.
  - Tersa: ≥ 10 clue triples.
  - Candela: ≥ 10 prompts, each with 2 pushbacks.
  - All facts backed by chunk keys.
- **Done when:** `content:check` passes.

### P20a: Normal content
- **Lane:** content · **Depends on:** P19c
- **Read:** AGENTS.md · progress.md · GD-10 (Normal table) · GD-7 · A10
- **Build:** `topics/normal.json` N1–N6, plus the Normal gate challenge sets (as P19c, ≥ 6 each).
- **Done when:** `content:check` passes.

### P20b: Hard content
- **Lane:** content · **Depends on:** P20a
- **Read:** AGENTS.md · progress.md · GD-10 (Hard table) · GD-7 · A10
- **Build:** `topics/hard.json` H1–H11, plus the Hard gate challenge sets (≥ 6 each).
- **Done when:** `content:check` passes.

### P21: Normal/Hard souvenir cards and counter-round content
- **Lane:** content · **Depends on:** P20b, P11 (the final attack list)
- **Read:** AGENTS.md · progress.md · GD-11 · GD-12 · A10 (souvenirs, counters) · `art/choreography/finale.md` (the attack list only)
- **Build:**
  - `souvenirs.json`: the **Normal and Hard** cards for every souvenir, each with a chunk key. (Easy cards are done in P19a/P19b.)
  - `counters.json`: per mode, ≥ 6 attacks from P11's list. Options A–D, the correct answer, a one-line justification and a chunk key.
- **Done when:** `content:check` passes, and every attack can be answered from the sources of its mode.

---

## INTEGRATION (Codex)

### P23★: Early playtest: the throne encounter on greybox (the owner signs off)
- **Lane:** code · **Depends on:** P07a (greybox + placeholder boss), P13, P14, P17b, P19a
- **Read:** AGENTS.md · progress.md · GD-8 · GD-9 · GD-10 · A6 (start, turn) · A5.6
- **Build** (comes **before** the gates and before any final art: D20):
  - A dev entry `?start=throne` that creates an Easy run and skips straight to the hall, with the gates auto-passed server-side. **Dev-only, disabled in production builds.**
  - The greybox throne room with the **placeholder boss**.
  - The throne intro (the fixed first line).
  - The 5-question debate using the **E1–E7 pool** and the S1–S4 cards.
  - Real AI judging, bias callouts with the **ego floor**, engraved dialogue, reactions mapped from `bossState`, a citations display.
  - Win → a placeholder "counter round coming" screen, and the lose path.
- **Done when:**
  - **The owner plays at least 3 full runs, typed.**
  - The real **cost per run** and **latency per turn** are measured and logged (compare with A18).
  - **The owner signs off that they immediately want another argument with him.** If not, log what's wrong and insert `P23-tune` (scoring, persona, rubric) before anything else.
  - **This sign-off unlocks the final art (P07b, P08, P09a/b, P11).**

### P23-tune: Speed + public throne link + UI fixes
- **Owner:** Codex · **Lane:** code · **Depends on:** the P23★ build (`phase/P23-throne-playtest`, not yet merged). Branch from it.
- **Why** (owner, 2026-12-21): the owner's local playtest waited **23–32 s per turn** (the P23 log measured a 28 s mean; target A11 ≤ 6 s). The next playtester (the owner's nephew) needs a real link. The owner wants it **public**: any Google account, no invite list.
- **Read:** AGENTS.md · progress.md (the P23★, P17a, P17b and P05 entries) · A6 (turn) · A7.1 · A7.4 · A11 (latency target) · A13 · A14 · A16 · `server/dev/`, `server/run/`, `server/library/`, `server/ai/`, `src/game/throne/`
- **Build:**
  1. **Speed:**
     - Embed the query once and reuse it for both retrieval sets, and run the alias resolution and both sets **in parallel**.
     - Give the persona a **minimal thinking budget** and turn the judge's thinking off, keeping P17b's empty-reply retry.
     - Reuse HTTP connections to Supabase and Gemini.
     - Find and fix the search failures (2 of 6 turns in P23).
     - Show the boss's reply text as soon as it's ready. Voice is out of scope.
  2. **Public throne link:**
     - Move the throne start out of the Vite dev middleware into a real `/api` route.
     - **Any signed-in Google account** can start an Easy throne run (gates skipped until P22, as in P23).
     - Protection comes from the existing caps: 3 runs a day per user, rate limits, and the `DAILY_BUDGET_USD` kill switch.
     - Vercel deployment protection must not block the link. The Supabase Auth redirect URLs must include it; list any dashboard step for the owner.
  3. **UI fixes:** the evidence cards cover the debate header and the boss's top line; citations are duplicated (e.g. "Thanos (MCU)" twice). Dedupe by key and by label.
- **Done when:**
  - **Median ≤ 8 s and p90 ≤ 12 s per turn** (send → boss text on screen), measured on the **deployed Vercel URL** over ≥ 10 turns, with 0 search failures. Numbers and cost go in the log.
  - A Google account that **isn't the owner's** can open the URL, sign in and play a full run to a win or a loss.
  - Caps verified on the deployment: a 4th run that day is refused.
  - Both UI bugs fixed (before and after screenshots described in the log).
  - `npm test`, `typecheck`, `lint`, `build` and `content:check` pass.
- **Not in this phase:** the gates (P22), the counter round (P24), voice (P25).
- **After it:** the owner shares the URL, and the P23★ sign-off comes from these playtests.

### P22: Gate slice
- **Lane:** code · **Depends on:** P23★, P19c
- **Read:** AGENTS.md · progress.md · GD-5 · GD-7 · A6 (start, turn) · A5.1
- **Build:**
  - Title → mode select → run start, from the bridge.
  - The three gate stages: faces speak (`Line[]` engraved on the faces), typed answers, pass/fail, the thrown-out scene, Candela's hint (it must match the run's hinted bias), the doors opening into the hall from P23★.
- **Done when:**
  - 5 manual Easy attempts each produce the correct pass/fail per gatekeeper.
  - A full typed run goes from the bridge to the debate result.
  - The cost per gate is logged.

### P24: Counter round and finale
- **Lane:** code · **Depends on:** P22, P08, P11, P21, P09b, P10
- **Read:** AGENTS.md · progress.md · GD-12 · GD-13 · A4.1 · A5.6 · `art/choreography/finale.md`
- **Build:**
  - The counter round: telekinesis attacks played from the cinematics clips (`AnimationMixer`), A–D with a 10 s timer, hits, the thrown-out path.
  - The finale, playing every GD-13 beat in order. VFX use `three.quarks` (lightning, glass shards, embers) and Rapier for any physical debris.
  - Beat 8: the player walks up the dais and sits on the throne (`sit` → `seated_idle` at `anchor_throne_seat`).
- **Done when:**
  - A full Easy run reaches the whisper, the win and the seated player on the throne.
  - 3 hits throws you out.
  - Every GD-13 beat is checked off.

### P25a: Voice input
- **Lane:** code · **Depends on:** P22
- **Read:** AGENTS.md · progress.md · A11 (STT) · GD-6 · A6 (`stt`)
- **Build:**
  - Hold-V push-to-talk with Web Speech (`en-IN` default, with a setting), interim results feeding the live engraving, and the final transcript sent as a `voice` turn.
  - The fallback: `MediaRecorder` → `/api/stt`, with caps.
- **Done when:** a voice-only debate works in Chrome, and the fallback works in Firefox.

### P25b: Voice output
- **Lane:** code · **Depends on:** P25a
- **Read:** AGENTS.md · progress.md · A11 (TTS, audio graph) · A10 (`voices`, `lines`) · A6 (`tts`)
- **Build:**
  - Verify and finalise `voices.json`.
  - `npm run tts:pregen` with a manifest, and static playback.
  - `/api/tts` live tokens.
  - The Web Audio graph (detune, convolver, buses).
  - Latency masking.
- **Done when:**
  - Every static line plays.
  - Live replies speak.
  - The **median release-to-voice latency is ≤ 6 s** (logged).
  - The voice cost per run is logged.

### P26: Win card, the throne home, modes UI, caps and the boss's return
- **Lane:** code · **Depends on:** P24
- **Read:** AGENTS.md · progress.md · GD-4 · GD-14 · A5.1 (`ON_THRONE`) · A6 (card, me) · A13
- **Build:**
  - Mode select (no spoiler toggle; D17) and the runs-left UX.
  - The win → `/api/card/:runId.png` plus the `/card/:runId` share page, with the Ultimate badge for Hard.
  - **`ON_THRONE` home:** a returning winner boots into the hall seated on the throne (3D, seated idle). From there: a new run, the Library, or the boss return.
  - The `boss_events` mechanism (the owner toggles it with SQL). The returning boss walks in through the hall doors → Fight (a new run) / Send away (the gatekeepers banish him).
- **Done when:**
  - A card renders with the handle, badge and best line.
  - The share link shows a preview.
  - A past winner reloads and starts on the throne.
  - Toggling a boss event shows the choice in the hall.

### P27: The Sage's Library page
- **Lane:** code · **Depends on:** P17a, P15
- **Read:** AGENTS.md · progress.md · GD-15 · A6 (`library`) · A7.3 · A8.6 · A15
- **Build:** `library.html` (mobile-friendly), `/api/library/ask` (theories schema, validated citations, caps) and a `/credits` page.
- **Done when:** 10 sample questions across the modes return 3–5 theories with valid citation links, and the cap is enforced.

---

## SHIP

### P28: Performance and polish
- **Owner:** Codex + Astra · **Depends on:** P26
- **Read:** AGENTS.md · progress.md · A5.2 · A5.3 · A11 (audio graph) · A12 (budgets)
- **Build:**
  - Staged loading (≤ 20 MB before control, ≤ 50 MB total) and texture and geometry compression.
  - An fps pass on the Air.
  - CC0 music and SFX integrated, with licences logged.
  - The audio mix.
- **Done when:** the budgets are met and logged, and a 60 s walk plus a full run hold 60 fps on High.

### P29: Security and abuse review
- **Owner:** Claude Code (review) + Codex (fixes) · **Depends on:** P26, P27
- **Read:** AGENTS.md · progress.md · A7.3 · A13 · A14 · A17
- **Build:**
  - Expand `evals/inject` to ≥ 50 cases.
  - An XSS sweep (no `innerHTML` anywhere).
  - An RLS audit, a secrets scan of the repo and bundle, CSP verification, and cap and rate-limit tests.
  - A licence audit: every npm dependency is permissive (A1.9), and every asset is listed in `art/LICENSES.md`.
  - Fix every finding.
- **Done when:** `eval:inject` is clean, there are no open high findings, and the report is in the log.

### P30: Launch
- **Owner:** Codex + You · **Depends on:** P28, P29
- **Read:** AGENTS.md · progress.md · A8.7 · A16 · A15
- **Build:**
  - Comics top-up: `topup.py` → re-parse → re-chunk deltas → re-embed the changed chunks within A16 limits → update the shared library in place.
  - `content:check` against the shared project.
  - Prod env vars and the credits page.
  - Deploy to production **after the owner's go**.
  - A smoke-test checklist: sign-in, one run per mode, a library question, the win card, the kill switch.
- **Done when:** the owner says it's live, and the launch entry is logged.
