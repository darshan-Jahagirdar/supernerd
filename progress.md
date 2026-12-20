# Progress

> Updated at the end of **every** session. Newest log entry on top. Keep entries short and factual.

## Status
- **Next phase:** P05 in progress on `phase/P05-embed-load`, **paused at the billing check** (see the P05 log entry). P06 (art) and P15 (code) can run in their own lanes.
- **Owner decision (D21):** Use one shared Supabase project, `Supernerd`. Treat shared data as live.
- **Supabase plugin:** verified Supernerd in Mumbai (`ap-south-1`). The project is healthy and the plugin can list tables in `public`.
- **Blockers:** P05 full embedding waits for the owner to confirm in AI Studio billing that the sample charge came from promotional credits, and for a storage choice (768 dims projects over A8.5's 350 MB).
- **Key handoff:** Required A16 settings present locally, in production settings and on the trusted P01 branch. Scope server credentials separately for each trusted preview. Verify the exact P15 return URL before testing sign-in.
- **Gemini (D22):** Tier 1 active, ₹750 monthly project cap verified, auto-reload off. Use eligible promotional credits only. Follow A16 before billable work. First deduction check in P05.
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
| P05 | Embed and load | Claude Code | doing | 2026-12-20 |
| P06 | Art pipeline test | Astra | todo | |
| P07a | Environment greybox | Astra | todo | |
| P07b | Environment final art | Astra | todo | |
| P08 | God of Comics statue | Astra | todo | |
| P09a | Souvenirs batch 1 + relics | Astra | todo | |
| P09b | Souvenirs batch 2 + treatments | Astra | todo | |
| P10 | Player avatar | Astra | todo | |
| P11 | Counter-round and finale choreography | Astra | todo | |
| P12 | Engine core | Codex | todo | |
| P13 | Interaction and evidence cards | Codex | todo | |
| P14 | Engraving, dialogue and reactions | Codex | todo | |
| P15 | App schema, auth and caps | Codex | todo | |
| P16 | Run engine (no AI) | Codex | todo | |
| P17a | Gemini client, retrieval and cost | Codex | todo | |
| P17b | Judge and persona | Codex | todo | |
| P18 | Characters content | Claude Code | todo | |
| P19a | Easy topics E1–E7 + playtest cards | Claude Code | todo | |
| P19b | Easy topics E8–E14 + remaining Easy cards | Claude Code | todo | |
| P19c | Easy gate challenges | Claude Code | todo | |
| P20a | Normal content | Claude Code | todo | |
| P20b | Hard content | Claude Code | todo | |
| P21 | Normal/Hard cards + counter content | Claude Code | todo | |
| P23★ | Early playtest: throne encounter on greybox (owner sign-off; unlocks final art) | Codex + You | todo | |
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
- **Redirect targets are resolved** in both DBs. MCU variant pages are titled `Name/Variant`.
- **Pipeline:** `pipeline/wikitext.py`, `parse_marvel.py`, `parse_mcu.py`, `topup.py`, `extract_films.py` (P02), `build_entities.py` + `resolver.py` (P03), `chunk.py` (P04). Run as `python3 -E -s pipeline/<script>.py <dump> <out.db> [patch.xml …]`. Patches are listed oldest first, and the newest copy of a page wins.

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

### 2026-12-20 · P05 (paused at the billing check) · Claude Code
- Done so far:
  - `supabase/migrations/101_library_schema.sql` applied to the shared project with `supabase db query --linked -f` (the CLI was already logged in; it uses the Management API, so no DB password). It creates only `sources`, `entities`, `entity_links`, `aliases`, `chunks` (`halfvec(768)`, stored `tsv`, HNSW cosine, GIN on `tsv` and `entity_ids`), `match_chunks` and RLS deny-all. It is idempotent and drops nothing. The DB was empty before (11 MB, no migration history).
  - Loaded through PostgREST upserts (service role): 7,656 sources, 128,947 entities, 1,440 links (both ends in scope), 262,857 aliases and the 300 sample chunks.
  - Sample: 300 chunks (100 per mode, lowest sha1 keys), **62,700 tokens (countTokens) = $0.0094**, plus a 5-text 512-dim check of 1,382 tokens ($0.0002) and 6 smoke queries of 66 tokens. Ledger: `data/embeddings/ledger.jsonl`. Real tokens are 0.86 × the chars/4 estimate, so the full run projects to ~13.7M tokens ≈ **$2.06**.
  - Mock test before the first paid call (A8.5): batches ≤ 100, a 429 retry, resume, no double embedding, unit-norm vectors.
- Checks so far: anon key gets `permission denied` on the tables and on `match_chunks`. The RPC returns in-mode rows on the sample (server time 31 ms). `pg_database_size` = 61.2 MB with the sample.
- **Size finding:** the sample measures 4.3 KB of heap and TOAST per chunk (vector 1.5 KB, text 0.9 KB, stored tsvector 1.06 KB) plus ~2 KB of HNSW. Projected totals with the 58 MB already loaded: 768 dims ≈ 450 MB; 512 dims ≈ 385 MB; 512 dims with `tsv` as an expression index instead of a stored column ≈ 320 MB. The target is 350 MB. P04's 292.5 MB estimate undercounted the stored tsvector and the HNSW tuples.
- The API's 512-dim output equals our 768-dim vectors truncated and renormalized (cosine 1.00000 on 5 texts), so the 512 fallback needs no re-embedding.
- This Mac's DNS lookup of the Supabase host takes ~5 s each time; `load.py` caches lookups per process.
- **Stopped at:** before the full embedding. Waiting for (1) the owner to confirm in AI Studio billing that the sample charge came from promotional credits with Prepay funds unchanged, and (2) the storage choice. Next: `python3 -E -s pipeline/embed.py --full --max-usd 3`, then load, measure, run the smoke queries.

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
