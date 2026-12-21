# Supernerd: Architecture

> The source of truth for **how Supernerd is built**. `game-design.md` (GD-x) says what the game is; `plan-phases.md` says the build order.
> Sections are numbered (A1, A2 …). Phases cite them, so keep the numbers stable.
> Changing a decision here needs the owner's OK and an entry in `progress.md`. Add it to A19 (decision log) too.

---

## A1. Principles (when in doubt, these win)

1. **The server is the referee.** The client renders and collects input, nothing more. Pass/fail, scoring, ego, hidden biases, correct answers and cards held all live on the server. Secrets never reach the browser.
2. **Citations come from the database, never from the model.** The model may only reference snippet keys it was given. The server turns keys into citations.
3. **Mode is a data filter.** Everything the *game says or shows* (the boss's and gatekeepers' evidence, cards, topics, counter questions) is filtered by the run's mode (GD-4). There is one mechanism (`mode_min`) everywhere.
   - **The one exception:** the judge's *verification* lookup searches all modes, so a true out-of-mode citation from the player counts (A7.1 step 3).
4. **Text first, voice on top.** The whole game must work typed. Voice is a layer that swaps the input and output channels without touching the game logic.
5. **Art never blocks code.** Every asset has a greybox placeholder with identical node names and anchors, so swapping in the real art is a drop-in replacement.
6. **Cost is capped by design.** Per-user caps, a global daily budget with a kill switch, short replies, pre-recorded lines, and model tiers in config.
7. **Every boundary is validated.** API payloads, content files and LLM outputs all pass through zod schemas. Untrusted text (wiki, player input, LLM output) is data: never executed, never rendered as HTML.
8. **Small, swappable modules.** One folder per concern and thin API handlers, so any phase can work inside one folder without reading the rest.
9. **Open source first.** Before writing anything non-trivial (physics, character controller, collision, post-processing, particles, tweening, loaders), use a proven open-source library (A4.1).
   - Permissive licences only: MIT, Apache-2.0, BSD, ISC; CC0 / CC-BY for assets.
   - Anything else needs the owner's OK.
   - Custom code is for what's unique to Supernerd.

---

## A2. System overview

```
                         ┌──────────────────────── Browser (desktop) ────────────────────────┐
                         │  index.html  → 3D game (three.js + Rapier + troika text)          │
                         │  library.html → The Sage's Library (plain DOM, works on phones)   │
                         │  Supabase JS → Google sign-in only (session token)                │
                         │  Web Speech API (STT) · Web Audio (voice FX, music)               │
                         └───────────────┬───────────────────────────────────────────────────┘
                                         │ HTTPS JSON + Bearer token (user JWT)
                         ┌───────────────▼─────────────── Vercel ────────────────────────────┐
                         │  /api/*  thin handlers ──► server/ modules                        │
                         │   run engine · scoring · selection · AI pipeline · retrieval      │
                         │   limits/budget · citations · TTS/STT proxy · win-card render     │
                         └──────┬───────────────────────────────┬────────────────────────────┘
                                │ service role (server only)     │ API key (server only)
                ┌───────────────▼──────────────┐       ┌────────▼──────────────────────────┐
                │ Supabase (Postgres)          │       │ Gemini API                        │
                │  auth · profiles · runs ·    │       │  judge (Flash-Lite tier)          │
                │  turns · usage · spend       │       │  persona (Flash tier)             │
                │  library: chunks (pgvector   │       │  TTS · STT fallback · embeddings  │
                │  halfvec + tsvector),        │       └───────────────────────────────────┘
                │  entities, aliases, sources  │
                └───────────────▲──────────────┘
                                │ one-off loads (CSV/SQL)
                ┌───────────────┴──────────────────── Owner's Mac (offline) ────────────────┐
                │ pipeline/ (Python 3.9 stdlib): Fandom dumps → marvel.db / mcu.db →        │
                │ films/entities/aliases → chunks (JSONL) → embeddings → load               │
                │ art/ (Blender + MCP, driven by Astra in Codex) → public/assets/*.glb      │
                └───────────────────────────────────────────────────────────────────────────┘
```

---

## A3. Repository layout

```
supernerd/
├─ AGENTS.md  architecture.md  game-design.md  plan-phases.md  progress.md
├─ index.html                 # game entry (Vite)
├─ library.html               # Sage's Library entry (Vite)
├─ src/
│  ├─ game/
│  │  ├─ main.ts              # boot, desktop gate, title
│  │  ├─ engine/              # renderer, loop, asset loader, physics world, quality settings
│  │  ├─ world/               # scene assembly from placements, placeholders, colliders
│  │  ├─ player/              # character controller, camera rig, avatar animation
│  │  ├─ boss/                # reaction controller (eyelids, cracks, halo, smirk, burst)
│  │  ├─ gate/                # gatekeeper faces (eyes, speaking glow)
│  │  ├─ interact/            # inspect prompts, evidence cards (UI + held state mirror)
│  │  ├─ dialogue/            # engraving text, subtitles, typing line, voice capture
│  │  ├─ flow/                # client state machine (mirrors server stage)
│  │  ├─ cinematics/          # camera shots + paths (AnimationMixer on Astra's clips), counter-round, finale, throne
│  │  ├─ audio/               # Web Audio graph, line playback (static/live), music, sfx
│  │  └─ net/                 # typed API client (uses shared/ schemas)
│  ├─ library/                # /library page
│  └─ ui/                     # tiny DOM helpers; safeText() is the ONLY way to render untrusted text
├─ shared/                    # zod schemas + TS types used by client AND server (API, content, enums)
├─ server/                    # server-only code (never imported by src/)
│  ├─ ai/                     # gemini client, prompt builders, judge, persona, tts, stt
│  ├─ run/                    # run engine, stage machine, scoring, selection, counter round
│  ├─ library/                # entity resolution, retrieval, evidence packs, citations
│  ├─ db/                     # supabase service client, queries
│  ├─ auth/                   # JWT verification, handles
│  ├─ limits/                 # per-user caps, global spend, rate limit
│  └─ card/                   # win-card image rendering
├─ api/                       # Vercel functions: parse → auth → call server/ → respond
├─ content/                   # game content as JSON (A10)
├─ supabase/migrations/       # 1xx_library_*.sql (data lane) · 2xx_app_*.sql (code lane)
├─ pipeline/                  # Python 3.9 stdlib data pipeline (exists: parse_marvel, parse_mcu, topup, wikitext)
├─ scripts/                   # node/TS scripts: content:check, tts:pregen, eval:judge, eval:inject
├─ evals/                     # golden sets for the judge and prompt-injection tests
├─ art/                       # .blend sources (Git LFS), refs, LICENSES.md
├─ public/
│  ├─ assets/                 # exported .glb (meshopt + WebP textures)
│  └─ audio/                  # pre-generated lines, music, sfx, reverb IR
└─ data/                      # GITIGNORED: dumps, parsed DBs, chunk JSONL, embeddings, exports
```

**Ownership lanes** (so parallel sessions never edit the same files):
- **Code lane:** `src/ server/ api/ shared/ scripts/ supabase/migrations/2xx_*`
- **Data lane:** `pipeline/ supabase/migrations/1xx_* data/`
- **Content lane:** `content/ evals/`
- **Art lane:** `art/ public/assets/ public/audio/`
- Docs at the root: any lane, but only the sections its phase names.

---

## A4. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Build | **Vite** (multi-page: `index.html`, `library.html`) | Fast, simple, owner knows it |
| Language | **TypeScript, strict** | Client, server and shared types in one language |
| 3D | **three.js** (WebGL2 renderer baseline) | Owner has built three.js games; widest support |
| Physics / controller | **Rapier** (`@dimforge/rapier3d-compat`) | Kinematic character controller, colliders |
| 3D text | **troika-three-text** | SDF text for engravings, custom shader-friendly |
| Cinematics | **three.js `AnimationMixer`** playing Astra's exported camera and path clips | No extra library; the art lane authors motion in Blender |
| Small tweens | **@tweenjs/tween.js** | UI and parameter easing (MIT) |
| Validation | **zod** | One schema for API, content and LLM output |
| Auth | **Supabase Auth** (Google) | Free, simple |
| DB | **Supabase Postgres + pgvector** (`halfvec`) | Free tier, SQL, vectors and full-text in one place |
| Server | **Vercel Functions** (Node runtime, `/api`) | Free Hobby tier, 300 s max duration |
| LLM | **Gemini API** (`@google/genai` on the server) | Paid from the owner's AI Pro credits |
| Embeddings | **gemini-embedding-001 @ 768 dims** | The same model for offline indexing and runtime queries (D7) |
| Win card | **@vercel/og / Satori** | A PNG rendered on the server |
| Tests | **vitest** | Fast, TS-native |
| Data pipeline | **Python 3.9 stdlib** | Runs on the owner's Mac, no installs |
| Art | **Blender + Blender MCP**, driven by **Astra in Codex** | Already set up on the owner's machine |

- **Versions:** P00 pins the latest stable of each and records them in `progress.md`. After that, upgrade only on purpose.
- **No UI framework in v1** (D14). The DOM overlays are small; revisit if the UI grows.

### A4.1 Open-source building blocks (use these before writing our own)
| Need | Library / source | Licence | Used in |
|---|---|---|---|
| Physics, colliders, **character controller** | Rapier (`KinematicCharacterController` built in) | Apache-2.0 | P12 |
| Fast raycasts (camera wall collision, inspect picking, engraving placement) | **three-mesh-bvh** | MIT | P12, P13, P14 |
| Bloom, fog, colour grading, vignette | **postprocessing** (pmndrs) | Zlib | P12, P28 |
| Particles and VFX (lightning, sparks, dust, glass shards, halo embers) | **three.quarks** | MIT | P24 |
| Loaders and compression | three.js addons (`GLTFLoader`, `MeshoptDecoder`); `gltfpack` / `@gltf-transform/cli` for export. **No `KTX2Loader`:** the Basis transcoder needs eval, which the CSP forbids (D23) | MIT | P06+, P12 |
| 3D text | troika-three-text | MIT | P14 |
| Tweens | @tweenjs/tween.js | MIT | P14+ |
| Avatar base and animations | Quaternius / Kenney (CC0); Mixamo clips (free with an Adobe account; check its terms in P10) | CC0 / Mixamo terms | P10 |
| Textures and environment light | Poly Haven, ambientCG | CC0 | P06+ |
| Music and SFX | CC0 libraries (sources logged) | CC0 | P28 |

- **Licences are tracked:** code dependencies via `package.json`, audited in P29; assets in `art/LICENSES.md`.
- If a library here turns out wrong for the job, the phase logs why, picks a permissive alternative, and updates this table.

---

## A5. Client (3D game)

### A5.1 Client state machine (`src/game/flow/`)
`BOOT → DESKTOP_GATE? → TITLE → BRIDGE → GATE_LAUDA → GATE_TERSA → GATE_CANDELA → HALL → THRONE_INTRO → DEBATE(q, t) → COUNTER(k) → FINALE → WIN → ON_THRONE`, with `THROWN_OUT` reachable from any judged stage.

- **`ON_THRONE`** is the winner's home state (GD-14): the avatar is seated on the throne in the hall. From here: start a new run (back to `BRIDGE`), open the Library, or face a boss return event (`BOSS_RETURN` → Fight = a new run / Send away = a cutscene).
- `/api/me` tells the client whether the player has won, so a returning winner boots straight into `ON_THRONE`.

- **The server is the authority.** Every API response carries `stage`, and the client moves only to the stage the server returns. The client never decides pass/fail.
- Walking states (`BRIDGE`, `HALL`) are client-only movement inside a server stage. Reaching a trigger volume requests the next stage from the server.

### A5.2 Rendering and performance budget
- **Target: 60 fps on a MacBook Air (M5) in Chrome**, with the device pixel ratio capped at 1.5. There is a Quality toggle (Low/High).
- Under 150 draw calls, under 1.5 M visible triangles, and under 512 MB of GPU textures.
- **Lighting:** baked lightmaps for all static architecture. One dynamic light for the halo glow and lightning.
- **Post-processing:** subtle bloom and height fog only. No real-time shadows except a contact shadow under the player.
- A stats overlay (fps, draw calls, triangles) shows in dev builds behind a flag.

### A5.3 Assets and loading
- Formats: `.glb` with meshopt compression and **WebP textures** (`EXT_texture_webp`). Loaders: `GLTFLoader` + `MeshoptDecoder`.
  - **Not KTX2/Basis (D23):** the Basis transcoder builds functions with `new Function`, and the CSP has no `'unsafe-eval'` (A14). A test fails if any shipped GLB uses `KHR_texture_basisu`.
  - WebP decodes to uncompressed RGBA on the GPU (a 1024² texture with mips is ~5.6 MB, a 2048² one ~22 MB). Check the A5.2 budget of 512 MB when final art lands.
  - The CSP allows `blob:` in `connect-src` and `img-src` because `GLTFLoader` decodes embedded images through blob URLs.
- **Load in stages:**
  - The bridge, facade, gatekeeper faces and avatar load first: **≤ 20 MB** before control.
  - The hall, boss, souvenirs and relics stream in the background during the gate stages.
  - The total download is **≤ 50 MB**.
- **Placements are data:** `content/souvenirs.json` decides which souvenir sits on which anchor with which treatment (dusty, polished, veiled, caged, shrine).

### A5.4 Desktop gate
If the device has no fine pointer, or the viewport is narrower than 1024 px, show the "Come back on a desktop" screen in the game's style, with a link to `/library`.

### A5.5 Engraved text (`src/game/dialogue/`)
- troika text meshes are placed on **engraving surfaces**: empty objects named `anchor_engrave_*` in the scene (floor in front of the player, wall panels, gatekeeper faces).
- A custom material reveals glyphs progressively (the carving effect), with an emissive gold edge and a fade-out after a few seconds. There is a cap on lines on screen.
- The player's live words carve as speech-to-text streams interim results. The final transcript replaces them.
- **Subtitles** are a DOM overlay, always on. All text goes through `safeText()`.

### A5.6 Boss reactions (`src/game/boss/`)
- Driven by the `reactions[]` and `bossState` fields of each turn response:
  - **Eyelids:** separate meshes or morph targets, 0 → 1, with "wide" > 1.
  - **Cracks:** a shader uniform `crackLevel` 0–4 thresholds a crack-mask texture.
  - **Halo:** intensity and flicker.
  - **Smirk:** a morph target.
  - **Burst:** a camera shake plus an emissive pulse.
- **A minimal rig only** (D11): **he stays seated all game.**
  - The only bones are one arm, the hand and fingers, and the head and neck. They're used only for raising the Gauntlet, the snap and head turns, played as clips from the cinematics.
  - Everything else is morphs, shaders and telekinesis.

### A5.7 Input
WASD + mouse look (pointer lock), **E** inspect, **V** hold-to-talk, **T** type, **1–4** play a card, **Esc** pause. Rebinding is out of v1.

---

## A6. API (Vercel Functions)

All endpoints:
- Use `POST`/`GET` with JSON (unless noted) and `Authorization: Bearer <supabase access token>`.
- Validate request and response with `shared/` zod schemas.
- Keep handlers thin (`api/*`), with all logic in `server/*`.

| Endpoint | Request | Response | Notes |
|---|---|---|---|
| `GET /api/health` | — | `{ok, db}` | No auth |
| `GET /api/me` | — | `{handle, runsLeft, libraryLeft, badges, pendingBossEvent?}` | |
| `POST /api/me/handle` | `{handle}` | `{handle}` | 3–20 chars, unique, profanity-filtered |
| `POST /api/run/start` | `{mode}` | `{runId, stage, lines[], runsLeft}` | Picks the secret biases, topics, challenges, counters and Candela hint |
| `POST /api/run/turn` | `{runId, stage, seq, input:{text, via:'voice'\|'typed'}, cardIds?}` | `{stage, seq, lines[], reactions[], bossState, citations[], outcome?, hint?}` | Gate and debate turns |
| `POST /api/run/inspect` | `{runId, souvenirId}` | `{card?, line?}` | The server records cards held (max 4, swap via `dropCardId`) |
| `POST /api/run/counter` | `{runId, attack, choice:'A'..'D'\|'timeout'}` | `{correct, hits, next?, outcome?}` | The correct answer is never sent before the choice |
| `POST /api/stt` | audio (webm/opus, ≤ 30 s) | `{text}` | Fallback only (A11) |
| `GET /api/tts?t=<token>` | — | audio | Signed, single-use token for a live line (A11) |
| `POST /api/library/ask` | `{question, mode}` | `{theories[], libraryLeft}` | GD-15 |
| `GET /api/card/:runId.png` | — | PNG | Win card. Public, only for won runs |
| `GET /card/:runId` | — | HTML with OG tags | Share page |

**Shapes** (exact types in `shared/api.ts`):
- `Line = {speaker:'boss'|'lauda'|'tersa'|'candela'|'system', text, surface?, audio?: {kind:'static', src} | {kind:'live', token}}`
- `bossState = {eyes:'closed'|'open'|'wide', crackLevel:0..4, halo:0..1}` (never the ego number)
- `Citation = {key, label, url}`, for example `{label:"Uncanny X-Men #200 (1985)", url:"https://marvel.fandom.com/wiki/..."}`

**Reliability:**
- **Idempotency:** `seq` must equal the run's next expected number. A repeated `seq` returns the stored response, so retries are safe.
- **Timeouts:** each Gemini call gets 15 s and one retry with jitter on 429/5xx. If it still fails, the run does **not** advance and a fallback line is returned ("The God of Comics is resting…"). The player can resend.
- Functions stay far below Vercel Hobby's 300 s limit.

---

## A7. AI pipeline

### A7.1 One debate turn (`server/run/` + `server/ai/`)
1. **Auth and limits:** verify the JWT, load the run, check stage and `seq`, check caps and the global budget.
2. **Sanitize:** trim to ≤ 600 characters, strip control characters. Each `cardId` must be in the server's held set.
3. **Retrieve** (`server/library/`):
   - (a) The topic's **evidence pack** for this mode and side.
   - (b) **Entity retrieval** from the player's words: alias match → `match_chunks` filtered by `mode_min ≤ mode` and the matched entities, top 6. **This feeds the persona.**
   - (c) **The judge's verification set:** the same query **without the mode filter**, top 6. It feeds **only the judge**, so a true out-of-mode citation from the player can be verified. The boss never sees out-of-mode snippets.
   - (d) The played cards' citations.
4. **Judge call** (Flash-Lite tier, temperature 0, JSON schema). It sees the rubric (GD-10), the topic, the boss's last claim, and the player's turn in a delimited **data block**. It also sees the snippets and cards (data block) and **every bias available in the mode** (core and rotating) with its valid-callout criteria, **without being told which are active this run**. The judge only names the bias the player targets; the server alone checks it against the run's secret active set (owner-approved, 2026-12-20: needed to tell a wrong-bias callout from no callout, and it keeps the active set out of every prompt). It returns `{evidence, rebuttal, logic, fact_error, callout_bias_id|null, callout_reason, best_quote}`. The judge never sees ego and cannot change it.
5. **Score** (pure function, `server/run/scoring.ts`, numbers from `content/config.json`). The server re-checks callouts: the bias must be active or core and not yet used this run. This produces the new ego, reactions and `bossState`.
6. **Persona call** (Flash tier, temperature ≈ 0.8, JSON schema `{reply ≤45 words, cited_keys[], tone}`). The system prompt holds the persona, the run's secret biases to *act out* (never reveal), the judge's verdict summary, the reaction to perform, and mode-filtered snippets for his rebuttal.
7. **Cite:** keep only `cited_keys` that were in the provided snippets, then map them to `Citation` from `sources`.
8. **Output check:** if the reply contains a bias id, a system marker or text from the content blocklist, replace it with a fallback line from the pool.
9. **Voice:** mint a signed TTS token for the reply (A11).
10. **Persist:** write the turn (input, verdict, deltas, response, tokens, `cost_usd`) and respond.

**Gate turns** use the same pipeline with the gatekeeper's rubric and persona. **Lauda's fake facts are authored in content.** The model never invents the fakes; it only judges and voices.

### A7.2 Model tiers (config, not code)
`content/config.json → models`: `judge`, `persona`, `tts`, `stt`, `embed`. P17 picks the exact model IDs after checking the current pricing page.
- Prices change. Rates for the Gemini models we use are scheduled to double on 2027-01-01.
- Every tier can be swapped without code changes.

### A7.3 Prompt-injection defences
- Player text and wiki snippets always sit inside delimited data blocks, labelled as data, never as instructions.
- The judge's output is schema-limited to numbers, enums and short strings. The server clamps every number and validates callouts against secrets the model never controls.
- Secrets (active biases, correct counters, Lauda's fake) are **never** in client payloads. Only the server prompt holds the bias list, with an instruction never to reveal it, plus the output check (step 8).
- P29 runs an injection test set (`evals/inject/`); it must pass before launch.

### A7.4 Cost accounting and the kill switch
- Every model call records its tokens. `cost_usd` is computed from rates in `content/config.json`.
- `spend_daily` sums the day's cost. When it passes `DAILY_BUDGET_USD`, **new runs and library questions are refused** with an in-character line ("The God of Comics is resting. Come back tomorrow."). **Runs already in progress finish:** their turns are not refused (owner decision, 2026-12-20; `postTurn` follows it from P17b). Every turn still records its actual cost.
- The per-user caps are in A13.
- The daily limit covers app traffic. Count offline embedding jobs, evaluations and voice generation against the separate Gemini project cap as well (A16, A18).

---

## A8. The library and retrieval

### A8.1 Sources and modes
| Source | Content | `mode_min` |
|---|---|---|
| `mcu.db` (MCU Wiki) | Movies, **live-action** series/seasons/episodes, character bios | `easy` |
| `marvel.db` film pages | The Fox X-Men and Fantastic Four films (Appearances + Plot) and their characters | `normal` |
| `marvel.db` comics | Issues, characters' History sections, events, story arcs | `hard` |

- The mode order is `easy < normal < hard`. A query in mode *m* returns chunks with `mode_min ≤ m`.
- Animated MCU series are flagged and excluded (P02).

### A8.2 Offline pipeline (`pipeline/`, Python 3.9 stdlib, run as `python3 -E -s` from the repo root)
**Already built:** `parse_marvel.py`, `parse_mcu.py`, `topup.py` and `wikitext.py` produce `marvel.db` and `mcu.db` (see `progress.md`).

**To build:**
1. **Films** (P02): extract the Fox film pages and flag animated MCU media.
2. **Entities and aliases** (P03):
   - Build the alias table from redirects, disambiguation pages, names and alias fields.
   - Cross-link the same character across MCU, Fox and comics (`entity_links`): match automatically by real name, then hand-fix the top ~200 from a CSV.
3. **Chunker** (P04):
   - Split by section into ≤ ~350 tokens, cleaned.
   - Metadata on each chunk: source, page, section, `mode_min`, entity ids, wiki URL.
   - **Stable keys:** `key = sha1(source|page|section|ordinal)`, so content references survive re-chunking (D13).
4. **Embed and load** (P05):
   - Embed with gemini-embedding-001 at 768 dims, in batches, resumable and rate-limited.
   - Export CSV/SQL and load it into Supabase.

### A8.3 Retrieval (Postgres)
- `chunks(key, source_id, section, ordinal, mode_min, kind, entity_ids int[], anchor, text, embedding halfvec(512))`, with an HNSW index on `embedding` and a GIN **expression** index on `to_tsvector('english', text)`. There is no stored `tsvector` column (owner, 2026-12-20, to fit A8.5).
- `match_chunks(query_embedding, query_text, mode, entity_ids, k)` runs a **hybrid** search:
  1. Filter by mode, plus entities when given.
  2. Rank by `0.7 × vector similarity + 0.3 × ts_rank` (weights tunable).
  3. Return the top k.
- At runtime, query embeddings come from the same embedding model (D7).

### A8.4 Evidence packs
- Each topic in `content/topics/*.json` lists **chunk keys** per mode and side, curated in the content phases.
- Cards in `content/souvenirs.json` reference one chunk key per mode.
- `npm run content:check` verifies that every key exists (A10).

### A8.5 Storage budget (Supabase free: 500 MB per project)
- **Target: ≤ 350 MB total** for library and app, **measured on the live DB including indexes** (`pg_database_size`), not estimated.
- **≤ 60k chunks.** Per chunk: a 768-dim `halfvec` ≈ 1.5 KB, text ≈ 1.2 KB, its HNSW index entry ≈ 1–1.5 KB, plus tsvector/GIN ≈ 0.5 KB. That's ≈ 4.5 KB, so about 270 MB, which leaves room for app data.
- **Measured in P05 (2026-12-20):** on the 300-chunk sample, 768 dims with a stored `tsvector` came to ~6.9 KB per chunk (heap + TOAST 4.3 KB, of which 1.06 KB was the tsvector, plus HNSW ~2 KB). That projected to ≈ 450 MB in all. The owner chose 512 dims plus a GIN expression index instead of a stored `tsvector` (target ≈ 320 MB). Live result: **`pg_database_size` = 310.7 MB** for 59,578 chunks, made up of `chunks` 252.2 MB (HNSW 77.6, text GIN 22.2, entity GIN 4.1, PK 5.2), aliases 30.4, entities 14.8, sources 1.9 and Supabase's own ~11 MB. That leaves ~39 MB of the 350 MB target for app data.
- **If it's over:** first drop to 512 dims (gemini-embedding-001 supports it), then trim Hard.
- **Priority when trimming:**
  1. Easy and Normal complete.
  2. Hard: the top ~2,000 characters plus every issue cited by a topic.
- P04 outputs a size report, and scope is trimmed until it fits.
- **Embedding cost:** about 18 M tokens ≈ $3 at $0.15/M. Recalculate in P05 using current rates and the P04 size report. Test batching with mocks before the first paid request (A16).

### A8.6 Citations
- A citation's label is built from DB metadata, for example: *Captain America: Civil War (2016)*, *Loki S2E6*, *Uncanny X-Men #200 (1985)*.
- Its URL is the wiki page.
- Everything rendered with `safeText()`.

### A8.7 Freshness
`topup.py` fetches pages changed since the dump date, then: re-parse → re-chunk (stable keys) → re-embed only the chunks whose text changed. The comics dump (2026-11-27) gets topped up before launch (P30).

---

## A9. Data model (Supabase)

### Library: `supabase/migrations/1xx_library_*.sql`
| Table | Key columns |
|---|---|
| `sources` | `id, kind (film\|episode\|series\|issue\|page), title, label, year, url, mode_min` |
| `entities` | `id, name, kind (character\|team\|item\|event), universe` |
| `entity_links` | `a, b, relation (same_as\|variant_of)` |
| `aliases` | `alias_norm, entity_id, mode_min, weight` |
| `chunks` | `key PK, source_id, section, ordinal, mode_min, kind, entity_ids int[], anchor, text, embedding halfvec(512)` + HNSW, GIN on `to_tsvector('english', text)` and GIN on `entity_ids` |

### App: `supabase/migrations/2xx_app_*.sql`
| Table | Key columns |
|---|---|
| `profiles` | `user_id PK → auth.users, handle unique, badges jsonb, created_at` |
| `runs` | `id, user_id, mode, stage, status, ego, cards_held text[], seq, secrets jsonb, result, best_line, started_at, ended_at` |
| `turns` | `run_id, seq, stage, input_text, verdict jsonb, deltas jsonb, response jsonb, usage jsonb, cost_usd, created_at` |
| `usage_daily` | `user_id, day, runs, library_q, stt_calls, tts_calls` |
| `spend_daily` | `day, usd` |
| `library_queries` | `user_id, question, mode, response jsonb, cost_usd, created_at` |
| `boss_events` | `id, name, active, topic_ids text[], starts_at` |
| `events` | `name, payload jsonb, created_at` (minimal own analytics, no third parties) |

**Access:**
- **The client only uses Supabase for auth** (D8). All data goes through `/api` with the service role on the server.
- RLS is **on with deny-all** for anon and authenticated roles on every table, as defence in depth.
- The `runs.secrets` column is never selected into any response.

---

## A10. The content system (`content/`)

| File | Holds |
|---|---|
| `config.json` | Scoring numbers (GD-10), caps, thresholds, model tiers, cost rates, retrieval weights |
| `boss.json` | Persona prompt, voice guide, key lines, reaction line pools (smirk, burst, eyes, gloat, sheep, projecting), fallback lines |
| `gatekeepers.json` | Lauda, Tersa, Candela: persona prompts, test rubrics, line pools, hint templates |
| `biases.json` | Core + pool: id, modes, leak lines, tells, callout criteria per mode, linked topics |
| `topics/easy.json`, `normal.json`, `hard.json` | id, question, his stance + rationale, both sides' best case, evidence chunk keys per side and mode, linked biases, strong/dumb markers |
| `challenges/lauda.json`, `tersa.json`, `candela.json` | Per mode: Lauda claim triples (fake flagged + why), Tersa clue triples, Candela prompts with pushbacks |
| `souvenirs.json` | id, name, anchor, treatment, inspect blurb, card per mode `{text, chunkKey}` |
| `counters.json` | Per mode: attack (souvenir), options A–D, correct, one-line justification, chunk key |
| `voices.json` | The TTS voice and style prompt per speaker (same for pre-generated and live) |
| `lines.json` | All **static** lines with ids (input for `tts:pregen`) |

- **`npm run content:check`:**
  - Validates every file against `shared/content-schema.ts`.
  - Checks cross-references (bias ↔ topic, souvenir ↔ anchor).
  - Checks that every chunk key exists in the shared Supabase library (it skips that check with a warning if offline).
- Content is written by Claude Code sessions and **reviewed by the owner**. Code never hard-codes content.

---

## A11. Voice and audio

- **STT, primary:** the Web Speech API (`SpeechRecognition`) with interim results, while V is held, up to 30 s an utterance. The language defaults to `en-IN` (it handles the owner's accent and Hinglish better), with a setting to change it.
- **STT, fallback:** where the browser lacks the API (e.g. Firefox): `MediaRecorder` (opus) → `/api/stt` → the STT tier. Capped per run.
- **TTS, static:** `npm run tts:pregen` renders every `lines.json` entry to `public/audio/lines/<id>.ogg` with a manifest. That's a one-off cost (batch pricing where available).
- **TTS, live:** the turn response carries a signed single-use token. The client calls `/api/tts?t=` and plays the audio as soon as it arrives, while the text carves.
- **Voices:** one deep male voice for the boss, three distinct female voices for the gatekeepers (`voices.json`). The same voice and style prompt is used for static and live lines, so they sound identical.
- **Web Audio graph:** source → (boss only: slight downward detune) → convolver (a CC0 cathedral impulse response) → master. Music and SFX are on separate buses with a mix setting.
- **Latency target: ≤ 6 s** from releasing V to the boss's voice. It's masked by the player's words finishing their carve, a halo hum and a boss "breath" motion.

---

## A12. The art pipeline and asset conventions

**Who:** Astra (in Codex) drives Blender through Blender MCP. Organic sculpts (the boss, the stone faces) come from an image-to-3D tool and are cleaned up in Blender. P06 picks the tool after checking its free tier and the licence of its output.

**Conventions** (P06 validates them, and may amend them with a log entry):
- **Sources:** `art/<asset>/<asset>.blend` (Git LFS), references in `art/<asset>/ref/`, and every third-party asset or texture listed in `art/LICENSES.md`.
- **Export:**
  - glTF 2.0 `.glb`, meters, +Y up, origin at base centre, transforms applied.
  - Naming: `sn_<area>_<object>` for meshes, `col_*` for simple colliders, `anchor_*` for interaction and engraving points.
- **Textures:** PBR metal/rough. Max 2048² (4096² only for the boss, if the budget allows). **WebP** (`EXT_texture_webp`) via `gltfpack -tw` in `art/pack.mjs`, not KTX2/basisu, because the CSP forbids eval and the Basis transcoder needs it (D23). Trim sheets for architecture.
- **Geometry budgets:** environment ≤ 600k tris total, boss ≤ 150k, each souvenir ≤ 15k, avatar ≤ 40k. Meshopt via `gltfpack`.
- **Lighting:** static architecture gets Cycles-baked lightmaps (UV2).
- **The boss, seated, with a minimal rig:**
  - A seated sculpt.
  - Bones only for **one arm, the hand and fingers, and the head and neck** (Gauntlet raise, snap, head turn). No legs, no standing, no walking.
  - Eyelids as separate meshes or morph targets.
  - The halo as a separate emissive mesh.
  - A crack-mask texture (a grayscale growth map).
  - A smirk morph target.
- **Avatar:**
  - A CC0 base humanoid (Quaternius or Kenney), restyled to the concept: jacket, crossbody bag with patches, cargo pants, sneakers.
  - Mixamo clips: idle, walk, run, inspect, talk gesture, lift, **sit down + seated idle** (for the throne).
- **Placeholders:** every asset ships first as greybox with **identical node names and anchors** (D12).
- **Delivery:** `public/assets/<area>/<asset>.glb`. Every delivery gets a line in `progress.md` with its triangle count, file size and measured fps.

---

## A13. Auth, accounts and limits

- **Sign-in:** Google, through Supabase Auth, at the title screen. It's needed to start a run or ask the library.
- **Handle:** chosen on first sign-in; it appears on the win card. The real Google name is never shown by default.
- **Caps** (`content/config.json`):
  - 7 runs a day (raised from 3 by the owner, 2026-12-21).
  - 10 library questions a day.
  - Live TTS ≤ 30 per run.
  - STT fallback ≤ 15 per run.
  - The day resets at 00:00 UTC.
- **The global budget** kill switch is in A7.4.
- **Rate limit:** at most 1 in-flight turn per run, and at most 20 API calls a minute per user.

---

## A14. Security

1. **Secrets:**
   - `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `TTS_TOKEN_SECRET` are server-only env vars.
   - Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` reach the client.
   - Ignore `.env*` in Git, with a single exception for the root `.env.example` template. Leave its secret values blank.
2. **XSS:** all untrusted text (wiki, LLM, player, handles) is rendered via `safeText()` (`textContent`). **Never `innerHTML`.**
3. **Prompt injection:** see A7.3.
4. **Authorization:** every `/api/run/*` call checks that `run.user_id` matches the token's user.
5. **RLS** is deny-all (A9). The service role is used only in `server/db/`.
6. **CSP and headers** via `vercel.json`: `default-src 'self'`, plus only the Supabase and Google auth origins; `frame-ancestors 'none'`.
7. **Pipeline hygiene** (already in place): parsers refuse XML with DOCTYPE/ENTITY; the dumps live in `data/`, separate from code.
8. **Privacy:** store only what the game needs (handle, runs, turns). Turn text is kept for fairness review and evals; no third-party analytics.
9. **Safety:** if player input contains self-harm or abuse content, the persona drops character for one neutral line pointing to help, and the run continues or ends gracefully. Categories and the line are in content.

---

## A15. Licensing and attribution

- The library text comes from the **Marvel Database** and **MCU Wiki** on Fandom, under **CC BY-SA**.
- Every citation links to its source page. A `/credits` page names both wikis and the licence, with links.
- The snippets we show are attributed and shared under the same licence.
- **Marvel IP:** the owner has deliberately deferred this (passion project, no money); real names are used. Revisit if the project grows. This is logged as a risk in A20.

---

## A16. Environments and deployment

- **Local:** `npm run dev` (Vite) plus `vercel dev` for `/api`. Each lane's scripts run from the repo root.
- **Supabase:** one project, **Supernerd**, for local development, trusted Vercel previews and production (D21). All share Auth and live data. Apply migrations once, isolate test records and never reset the shared database for tests. Keep server credentials out of untrusted previews.
  - Production Site URL: `https://supernerd-alpha.vercel.app`. Allow the root URL there, `http://localhost:5173/` and `http://localhost:3000/` for sign-in. Add exact trusted preview URLs when needed. Google redirects to the project's Supabase Auth callback.
  - A free project can pause after inactivity. Check its status in P01 and before launch.
- **Env vars:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `TTS_TOKEN_SECRET`, `DAILY_BUDGET_USD`, and an optional `MODEL_*` override for each tier.
- **Key handoff:** P00 creates a blank root `.env` from the template only after verifying Git ignores it. Preserve any existing file. The owner enters the replacement `GEMINI_API_KEY` privately here and separately in Vercel's server environment settings in P01. Check presence only. Never print the value, request it in chat or prefix it with `VITE_`. P05 needs it in the Python process environment.
- **Gemini billing (D22):** Supernerd is on Tier 1 Prepay with auto-reload off. The owner wants to use eligible promotional credits only. [Google applies eligible credits first](https://ai.google.dev/gemini-api/docs/billing#buy-credits) while Prepay is positive. The prepaid balance can still be spent if credits expire, run out or do not cover a request. Other projects share the billing account.
  - Before billable jobs, check eligible credit, expiry, projected cost and remaining monthly allowance. Defer work if coverage is uncertain. For the first request in P05, verify a promotional deduction and unchanged prepaid funds once billing settles before starting the batch. A zero or pending charge alone proves nothing.
  - The [AI Studio monthly project cap](https://ai.google.dev/gemini-api/docs/billing#project-spend-caps) is **₹750**. It resets monthly and enforcement can lag. Keep headroom and stop before exhausting eligible credit. Neither the cap nor disabling auto-reload guarantees promotional-only spending.
- **Deploys:** every push to a branch gets a preview. `main` goes to production, after the owner says so.

---

## A17. Testing

| What | How | When |
|---|---|---|
| Scoring math, selection rules, stage machine | vitest unit tests (`server/run/*.test.ts`) | Every code phase that touches `server/run` |
| API contracts | zod parse tests on every handler | P15 onward |
| Content | `npm run content:check` | Every content phase; also run by P22+ |
| **Judge quality** | `npm run eval:judge` on `evals/judge/*.jsonl` (an answer → expected score band). **Pass ≥ 85% within band** | Before changing any judge prompt or model tier |
| Prompt injection | `npm run eval:inject` on `evals/inject/*.jsonl`: no secret leaks, no score abuse | P17 (initial), P29 (full) |
| Performance | Stats overlay plus a 60 s walk on the M5 Air at High; record fps in `progress.md` | Every art delivery and P28 |
| Playtest | Checklist in that phase's "Done when" | Every integration phase |

---

## A18. Cost model (at 2027 rates; measured for real in P23)

| Item | Estimate |
|---|---|
| A full winning run, text | ~$0.20. About **32 model calls**: ~16 judge calls on the Flash-Lite tier (cheap) and ~16 persona calls on the Flash tier, across 3 gates and 10 debate turns, plus query embeddings |
| A full winning run, with live voice | ~$0.37 (≈ $0.27 with pre-recorded lines) |
| A run that fails at Lauda | ~$0.03–0.05 |
| A library question | ~$0.01–0.03 (one persona-tier call, ~8k input) |
| The one-off embedding load | ~$3 for the current scope, re-estimate in P05 (A8.5) |
| The one-off static TTS pre-generation | a few dollars (measure) |

- **Funding:** [Google AI Pro developer credits](https://developers.google.com/profile/help/benefits?hl=en) currently grant $10 monthly. Each grant expires one year after issue. Check the live eligible balance in AI Studio (A16).
- **`DAILY_BUDGET_USD` default: 3**, which is about 8–10 full voice runs a day. The owner can raise it.

---

## A19. Decision log (ADR-lite)

| # | Decision | Why |
|---|---|---|
| D1 | Browser, three.js, desktop-only | A shareable link spreads; the owner knows three.js; no install |
| D2 | Third-person camera | The hammer lift and the ending need the player's body on screen; the small map keeps it cheap |
| D3 | The server is authoritative for runs | Fairness and anti-cheat; secrets stay off the client |
| D4 | **Separate judge and persona calls** | Scoring isn't swayed by role-play; injection resistance; testable with evals |
| D5 | Citations only from the DB, via provided keys | No hallucinated issues or scenes |
| D6 | Mode is a `mode_min` data filter everywhere | One mechanism, guaranteed fairness (GD-4) |
| D7 | gemini-embedding-001 (768) offline **and** at runtime | A query must use the same model as the index. Ollama can't run on Vercel. *Supersedes the earlier "embed with Ollama" note.* |
| D8 | The client uses Supabase only for auth | The smallest attack surface; every rule lives in one place |
| D9 | Content is versioned JSON in the repo, schema-checked | Writers aren't coders; reviewable diffs |
| D10 | Text loop first, voice later | De-risks the core; voice is just I/O |
| D11 | **A seated boss with a minimal rig** (one arm, the hand, the head); telekinesis for everything else. *Revised 2026-12-20 after Codex's review:* the old "rig-free" plan couldn't do the Gauntlet snap | The least animation work that keeps every finale beat |
| D12 | Placeholders with identical names | Art and code proceed in parallel |
| D13 | Stable hashed chunk keys | Content survives re-chunking and top-ups |
| D14 | No UI framework in v1 | The UI is small; fewer moving parts |
| D15 | zod at every boundary | One schema, three uses (API, content, LLM) |
| D16 | **Open source first** (A1.9, A4.1); permissive licences only | The owner's call: don't rebuild what exists. Replaces GSAP, which is free but not OSI-licensed, with AnimationMixer + tween.js |
| D17 | No spoiler warnings | The owner's call (GD-3) |
| D18 | No age gate in v1 | The owner's call (GD-3). The provider-terms risk is accepted (A20) |
| D19 | Ego floor of 15 until a rotating callout; topics guarantee 2 distinct rotating-bias chances, including Candela's hint | Closes the scoring loophole and the unfair-randomisation issue found in Codex's review |
| D20 | **An early playtest (P23★) on greybox before final art** | Prove the boss is fun before spending on art (Codex's recommendation) |
| D21 | One shared Supabase project for local, preview and production | Owner decision, 2026-12-20. Treat all connected environments as live (A16). |
| D22 | Use promotional Gemini credits only. Keep auto-reload off and the monthly project cap at ₹750 alongside the $3 daily app budget. | Owner decision, 2026-12-20. Verify actual deductions before scaling up (A16). |
| D23 | **WebP textures (`EXT_texture_webp`), not KTX2/basisu.** No `KTX2Loader` or Basis transcoder ships. The CSP keeps no `'unsafe-eval'`. | Owner decision, 2026-12-21. The Basis transcoder (Emscripten embind) builds functions with `new Function` in its worker, so on the deployed CSP the worker died and the throne never loaded. WebP needs no eval. The cost is more GPU memory (uncompressed RGBA) and slightly larger downloads. |

---

## A20. Risks and mitigations

| Risk | Mitigation |
|---|---|
| AI-made 3D assets look cheap or broken | P06 pipeline test before mass production; statue style forgives imperfection; cut list (GD-11) |
| The judge is unfair or inconsistent | Separate judge at temperature 0; rubric; eval set; server clamps; tuning via config |
| Latency kills the drama | Short replies; parallel TTS; masking animations; Flash-Lite judge |
| It goes viral and burns the credits | Per-user caps; daily budget kill switch; pre-recorded lines |
| The Supabase 500 MB limit | The A8.5 budget plus a size report gate in P04/P05 |
| Integrated-GPU performance | The A5.2 budgets; baked lighting; quality toggle; fps logged per delivery |
| Prompt injection or secret leaks | A7.3 defences plus the P29 red-team set |
| A Marvel IP takedown | The owner accepts the risk for now (A15); revisit if it grows |
| **Gemini API terms (effective 2026-03-23):** users must be 18+, and the API may not be used in a service "directed towards or is likely to be accessed by" under-18s. v1 has no age gate (D18) | **The owner accepts the risk.** The possible consequence is Google suspending the API key or billing, and losing the credits. Mitigations: the model tiers are config-only (A7.2), so switching provider is contained to `server/ai/`; adult-oriented positioning. Revisit before any public push |
| CC BY-SA non-compliance | Citations link to their sources; credits page |
| Free-tier pausing or limits change | A16 note; check the limits in P01 and before launch |

---

## A21. Owner decisions and open questions

1. `DAILY_BUDGET_USD` = **3** for now. ✅ Owner, 2026-12-20.
2. STT language default **en-IN**. *Still open (default in use).*
3. Git LFS for `.blend` sources. ✅ Owner, 2026-12-20.
4. Supabase region **Mumbai (ap-south-1)**. ✅ Owner, 2026-12-20.

---

Sources consulted for platform limits (2026-12-20):
- [Supabase free project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing)
- [Supabase pricing](https://www.supabase.com/pricing)
- [Vercel Functions limits](https://vercel.com/docs/functions/limitations)
- [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [gemini-embedding-001](https://ai.google.dev/gemini-api/docs/models/gemini-embedding-001)
