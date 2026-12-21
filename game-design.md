# Supernerd: Game Design

> The source of truth for **what the game is**. `architecture.md` says how it is built and `plan-phases.md` says in what order.
> Sections are numbered (GD-1, GD-2 …). Phases cite them, so keep the numbers stable when editing.
> Everything here was decided by the owner on 2026-12-19/20. Changing anything needs the owner's OK and a note in `progress.md`.

---

## GD-1. Purpose and pitch

**Comic books should reach every kid.** That is the heart of Supernerd.

The **God of Comics** hoards every comic book because he is afraid. If other people read them, someone might match his knowledge and take his throne. The player walks into his cathedral with nothing but what they know. They get past his three gatekeepers, out-argue him in a debate, survive his attack and lift the hammer he never could. Then the comics are free for the world.

- Winning frees the comics **figuratively**. The app never hosts comics to read.
- Platform: desktop browser, full 3D, third person (see `architecture.md`).
- No money is involved. This is a passion project.

---

## GD-2. Lore (internal bible: hinted at, never dumped)

Players never get this as exposition. It leaks through dialogue, the room and one or two lines.

1. **The Sage** kept every comic book safe in a library-cathedral and shared them with anyone who came.
2. **The God of Comics was once a Super Nerd**: a kid who loved comics more than anything. He beat the Sage in a contest of knowledge and took the throne. Then he got greedy and locked it all away.
3. **His insecurity:** he knows what he did was wrong. Any kid who loves comics the way he once did is exactly what could replace him. That is why he fears you.
4. **The halo is the Sage's, and it is stolen.** It flickers when his biases are exposed because it was never his.
5. **Mjolnir and Stormbreaker were the Sage's.** They sit sealed under glass. He is not worthy, cannot open the glass and cannot use them. He tried once. He never looks at them.
6. **The three gatekeepers:**
   - **Lauda** worships him and owes him everything.
   - **Tersa** serves whoever sits on the throne and wants this over with.
   - **Candela** was the Sage's guardian. She stayed and waited for someone worthy. She quietly helps the player.
7. **When the player wins,** the comics are freed. The Sage is freed too, as lore or as a final shot; that is decided in GD-16.

**How lore leaks** (examples; the full set is written in content phases):
- Candela, looking at the glass cases: *"Those were the Sage's. The glass opens for the worthy. He tried once. Only once."*
- The boss, if the relics come up: *"Decorations."* Then he changes the subject.
- The halo flickers whenever a bias callout lands.

---

## GD-3. Tone and content rules

- **Audience (v1):** open to everyone. There's no age gate or confirmation (owner decision, 2026-12-20). The AI-provider terms risk is recorded in `architecture.md` A20.
- **Rating: PG-13.**
  - Sarcasm and contempt are fine, and mild swearing ("damn", "hell") is fine.
  - No f-bombs and no slurs.
  - Lauda's devotion is an obsessed-fangirl crush, never sexual.
- **He mocks ideas, never the player's identity.** Never their appearance, nationality, gender or anything real about them.
- **Every fact in the game must be real.**
  - Citations come from the library database, never invented (see `architecture.md` A8).
  - **The one deliberate exception:** Lauda's fake facts in her test, which are authored and marked as fake in content.
- **No spoiler warnings, anywhere** (owner decision). Players are expected to have watched the releases; if they haven't, that's fine.
- **Characters never break character,** except for safety (see `architecture.md` A14).

---

## GD-4. Modes

| Mode | What the game may know and use | Reward |
|---|---|---|
| 🟢 **Easy** | MCU movies **and** MCU live-action series (WandaVision, Loki, Falcon and the Winter Soldier, …) | Super Nerd |
| 🟡 **Normal** | Easy + the X-Men movies + the Fantastic Four movies (the Fox films) | Super Nerd |
| 🔴 **Hard** | Normal + the comic books, including stories never adapted | Super Nerd + **Ultimate** badge |

- **All three modes are open from the start.** The player picks a mode at the gate before the run begins.
- **Animated series** (What If…?, X-Men '97) are **not** included in any mode.
- **The fairness rule:** in a mode, everything (boss arguments, gatekeeper tests, evidence cards, retrieval, counter-round questions) uses **only** sources allowed in that mode.
  - The boss can never hit an Easy player with a comic fact.
  - In Easy and Normal, his comics snobbery is a taunt ("real fans read"), never a weapon.
- **A player may cite anything true.** The judge accepts a correct citation from outside the mode as valid evidence; it verifies against **all** modes (`architecture.md` A7.1). The boss stays inside the mode and just sneers at it ("Reading ahead, are we?").

---

## GD-5. A run, start to finish

A **run** is one attempt: from the bridge to winning, or to being thrown out.

```
 BRIDGE ──► GATE: pick mode ──► LAUDA ──► TERSA ──► CANDELA ──► HALL (walk + inspect)
                                  │fail      │fail      │fail          │
                                  ▼          ▼          ▼              ▼
                              THROWN OUT (run used)               THRONE DEBATE (5 questions)
                                                                        │ ego > 0 after Q5 → THROWN OUT
                                                                        ▼ ego hits 0
                                                                   COUNTER ROUND (4–5 attacks)
                                                                        │ 3 hits taken → THROWN OUT
                                                                        ▼
                                                                   FINALE ──► WIN: Super Nerd + win card
```

- **Runs per day:** 7 per account, across all modes (raised from 3 by the owner, 2026-12-21). The count resets at midnight UTC.
- **Thrown out:** a short scene of being thrown back over the bridge, a sarcastic line from whoever beat you, and the run count shown.
- **Returning winners** start seated on the throne in the hall (GD-14). Starting a new run takes them back to the bridge.
- **The walk is quiet.** The boss says nothing until the throne debate. The gatekeepers (stone faces on the facade) do the talking at the gate.

---

## GD-6. Controls and how you talk

| Action | Input |
|---|---|
| Move / look | WASD + mouse (third-person camera) |
| Inspect a souvenir | **E** when near it |
| **Talk** | **Hold V** (push-to-talk) and speak |
| Type instead | **T** opens a typing line, **Enter** sends |
| Play an evidence card | **1–4** while talking, or click the card |
| Pause / settings | **Esc** |

- **Words are engraved into the world, not shown in a chat box.**
  - While you speak, your words carve into the marble floor in front of you in gold.
  - The boss's and gatekeepers' words carve into the walls or stone faces.
  - Subtitles are always on as well, for readability and accessibility.
- **Voice in:** the browser's speech-to-text streams the live engraving. Where the browser lacks it, audio goes to the server for transcription (`architecture.md` A11).
- **Voice out:**
  - The boss and gatekeepers speak with distinct AI voices.
  - Scripted lines are pre-recorded; live replies are generated.
  - The boss's voice is pitched down with cathedral reverb.
- **Build order:** the whole game works in text first. Voice is a layer added on top later.

---

## GD-7. The three gatekeepers

All three are female, giant stone faces on the cathedral facade. Each opens her eyes when she is beaten. When all three are beaten, the doors open.

### Lauda: the bootlicker (gate 1, tests *knowledge*)
- **Personality:** adores the God of Comics, lives to praise him, an obsessed fangirl crush (PG-13). Treats the player as an annoying pilgrim. Drops "His Divinity" constantly.
- **Test:** she states **3 claims** about a mode-appropriate topic. **One is false, and it flatters the boss.** The player must name the false one and say why.
- **Pass:** the correct pick plus a reason that holds up (judged). One attempt.
- **Sample voice:** *"His Divinity read every issue twice before you were born. Now, three truths about the Infinity Stones. Well. Mostly truths."*

### Tersa: the impatient one (gate 2, tests *theory*)
- **Personality:** arrogant, bored, wants this finished. Terse sentences, constant sighing, interrupts.
- **Test:** she shows **3 clue cards** (facts from the mode's sources). The player has **60 seconds** to state a theory connecting at least two of them.
- **Pass:** a coherent theory that uses at least 2 clues correctly (judged). One attempt.
- **Sample voice:** *"Three clues. Sixty seconds. Try not to waste either."*

### Candela: the kind one (gate 3, tests *defence*)
- **Personality:**
  - The only one who feels human: warm, fair and quietly sad.
  - She was the Sage's guardian.
  - She never openly defies the boss, but she is on the player's side.
- **Test:**
  1. The player picks a side on a prompt.
  2. Candela pushes back **twice**, fairly.
  3. The player must hold their position with at least one specific piece of evidence, without contradicting themselves.
- **Pass:** they held the position with evidence (judged). One attempt.
- **Her gift:** when you pass, she whispers **one hint** about one of this run's hidden biases (always one you'll get a real chance to call out, GD-9), as a riddle that points at a tell. Example for Doom worship: *"Count how often he polishes one mask."*
- **Her secret act:** she is the one who quietly removed the stones from the Gauntlet (it pays off in GD-13).

---

## GD-8. The God of Comics

### Who he is
- **Arrogant, contemptuous and sarcastic,** with a voice that doesn't care about anything, and a superiority complex: "I am above all".
- **Underneath, insecure.** He is scared that someone knows as much as he does, and scared that someone will take what he stole. He knows he is in the wrong (GD-2).
- **He never shows frustration,** until it bursts out.

### How he sounds
- Short and cutting, usually under 45 words a reply (which also keeps voice cost down).
- He talks down to the player ("pilgrim", "child", "tourist").
- He calls Cap by his plain name: "Steve Rogers" (or "Rogers"), and Sam as "Sam Wilson" (or "Wilson"). He never says the title "Captain America". Refusing the title is the tell, and players spot it easily (owner, 2026-12-20).
- He never says "Mjolnir"; it's "that hammer", or he changes the subject.
- Occasional mild swearing (PG-13).

### How he looks and moves (seated, minimal rig: see `architecture.md` A12)
- A giant meditating statue on the throne: eyes closed, the stolen halo above his head.
- **He never stands up or walks, not once in the whole game.** A god doesn't get up for you.
- Only **one arm, his hand and his head** can move (raising the Gauntlet, the snap, turning to look). Everything else he does by **telekinesis**.
- **Reactions** (driven by the judge's verdict each turn, see GD-10):

| Trigger | Reaction |
|---|---|
| A dumb answer (factual error, no evidence, dodging) | **Smirk** + a befitting comeback. Cracks partly heal. |
| A good argument | A gold **crack** spreads across the stone, sized by damage. |
| A real case (first time a turn's damage ≥ 6) | **Eyes open** for the first time. Now he's listening. |
| Threatened (ego ≤ 25, or any valid bias callout) | **Eyes open wide.** |
| A bias callout lands | **Burst:** an angry outburst line. The halo flickers. Big crack. |
| Low ego (≤ 10) | Constant halo flicker; his voice wavers. |

### Key lines (fixed)
- **First words** (when the player reaches the throne): *"Let's get you thrown out of here in a minute."*
- **The last line before his final attack:** *"I am God of Comics."*
- **The player's last line** (whispered): *"…I am Super Nerd."*

---

## GD-9. Biases

### Core: always on, every run, every mode
| Bias | How it leaks | Calling it out |
|---|---|---|
| **Hates Cap** | Calls him "Steve Rogers" (and Sam "Sam Wilson"), never the title "Captain America". Twists every Cap topic against him. Cap's shield is dusty, cracked and on the bottom shelf. | Show him he excuses in others what he condemns in Cap. |
| **Fears Mjolnir (and Stormbreaker)** | Never looks at the sealed glass. Changes the subject. His voice drops. | Bring up worthiness (*Age of Ultron* party scene, *Endgame*; Hard: *Thor* #390). He deflects, and the deflection is the tell. |
| **Cocky over kind** | Loves Loki, Thanos and early Tony. Sneers at the humble, nice, smiling heroes. | Show him that his cocky favourites became great by turning kind (Loki in *Loki* S2, Tony in *Endgame*). |

The core biases make his personality consistent. Players learn them fast, so a core callout is worth less (**+10**, once per bias per run) than a rotating one (**+25**). The **rotating** biases are where a run's real skill lies.

### Rotating pool: 3 per run, drawn from biases available in the chosen mode
| # | Bias | Modes | How it leaks | The callout that cracks him |
|---|---|---|---|---|
| R1 | **Doom worship** (he sees himself in Doom) | E N H | Always sides with Doom. Doom's mask is a polished shrine. | E: evidence from *Avengers: Doomsday*, pulled from the library (never invented). N: *Fantastic Four* (2005). H: **Secret Wars #9 (2015)**: even God Emperor Doom admits Reed would have done better. |
| R2 | **Ends justify the means** | E N H | Backs Thanos, He Who Remains, the Illuminati. | He'd never accept that logic used *on him*. E: Thanos, *Loki* S1. H: *New Avengers* vol 3 (2013), *Civil War II* (2016). |
| R3 | **Originals only** (legacy hate) | E N H | Rejects Sam as Cap, Jane Foster's Thor, Kamala, Miles, X-23. | **He replaced the Sage. He is a legacy character himself.** |
| R4 | **Power = worth** | E N H | Cosmic beings matter, street-level heroes are nobodies. | Worth isn't power: Cap and Mjolnir (E: *Endgame*; H: *Thor* #390, 1988). |
| R5 | **The villain was right** | E N H | "Killmonger, Thanos and Magneto are the only honest ones." | Make him defend a villain who was plainly wrong. He will, and that exposes it. |
| R6 | **Fanboy-hero hate** | E N H | Kamala (an Avengers fangirl) and Peter (a nerdy kid) are "children playing hero". | They are the player, and they are him before the throne. |
| R7 | **Early-Tony only** | E N H | Loves the playboy, erases his growth. | Tony's arc to *Endgame*'s sacrifice. |
| R8 | **Family is weakness** | E N H | Mocks the Fantastic Four as "a sitcom". The FF "4" badge is thrown in a corner. | The FF share their discoveries and face Galactus *together* (E: *First Steps*; H: *FF* #48–50, 1966). He hoards. |
| R9 | **Mutant supremacy** (Magneto-leaning) | N H | "Homo superior", contempt for humans. | N: *X-Men* / *First Class*. H: Magneto himself took over Xavier's school (*Uncanny X-Men* #200, 1985). |
| R10 | **Teacher-hate** (despises Xavier) | N H | Sneers at anyone who teaches kids. Cerebro is turned to face the wall. | Xavier is the Sage. He fears what teaching creates: the player. |
| R11 | **Power should never be surrendered** (Phoenix) | N H | Calls Jean weak for giving the power up. The Phoenix emblem is veiled. | N: *The Last Stand*, *Dark Phoenix*. H: *X-Men* #135/#137 (1980), *AvX* #11 (2012). |
| R12 | **Comics snob** | H (a taunt only in E/N) | "MCU tourists". | He quotes films whenever it helps him. Show the double standard. |
| R13 | **Retcon cherry-picking** | H | "That issue doesn't count", but only when he's losing. | A library citation proves it's canon. |

### Selection rules (server-side, secret)
- Pick 3 rotating biases available in the mode.
- **Candela's hint** is one of those 3, and it is always a bias that has a linked topic this run.
- **The run's 5 topics must give real chances at 2 *different* active rotating biases**, and one of them must be Candela's hinted bias. Two topics that both link only to the same bias count as one.
- The room shows tells for **all** biases all the time (GD-11), so the room itself doesn't give the run away. Candela's hint and the boss's in-debate behaviour do.
- A **valid callout** must: (a) target an active bias, or a core bias not yet called out this run, and (b) point at the inconsistency or tell with something specific. Just naming the bias ("you hate Cap") is not enough.
- Calling out a bias that **isn't active** gets a mocking line ("Projecting, pilgrim?") and heals him a little.

---

## GD-10. The throne debate

### Structure
- **5 questions per run.** For each question:
  1. He states the topic **and his stance** (driven by his biases).
  2. The player argues against it (the player always takes the other side).
  3. He rebuts.
  4. The player gets **one follow-up**.
- That makes **10 judged player turns** per debate. If the player agrees with his stance, he mocks them as a sheep and the turn scores 0.
- Topic selection is per run and secret: 5 topics allowed in the mode, at least 2 linked to active biases, never repeating a topic from the player's last 2 runs if possible.

### Scoring (defaults: tunable in content config, see `architecture.md` A10)
The **judge** (a separate AI call, not the boss persona) scores each player turn:

| Field | Range | Meaning |
|---|---|---|
| `evidence` | 0–3 | 0 none or false · 1 vague · 2 a specific scene or issue · 3 specific, accurate and directly relevant |
| `rebuttal` | 0–3 | Does it answer *his* point? |
| `logic` | 0–3 | Coherent, no self-contradiction |
| `fact_error` | bool | Contains a false claim |
| `callout` | bias id or null | A bias callout attempt; the server validates it against the run's secrets |

- **Damage** = `evidence×1.5 + rebuttal×1 + logic×0.5`, so **max 9 per turn**.
- **Playing a relevant evidence card** guarantees `evidence ≥ 2` for that turn, as long as the card is relevant (the card *is* a real citation).
- **Valid bias callout:** **+25 damage** for a rotating bias, **+10** for a core bias. Each bias can be called out once per run.
- **`fact_error`:** he heals **+5** (smirk).
- **Empty, off-topic or agreeing with him:** he heals **+3**.
- **Ego** starts at **100**. The player wins the debate the moment ego hits **0**. If ego is still above 0 after question 5, the player is thrown out.
- **The ego floor (v1, owner decision):** until at least one **rotating** bias has been validly called out, ego **cannot drop below 15**.
  - Visually, the cracks stop spreading and he gloats: *"Facts. How quaint. You still don't know me."*
  - A rotating callout removes the floor.
- **Design intent:** **ten flawless arguments still can't break him.** You must read *this run's* hidden biases and call at least one out. That is the whole point of the boss. The owner will revisit this after real players try it.
- **Cracks** are shown at ego thresholds 75 / 50 / 25 / 10 (see GD-8). The player never sees a number.

### What "strong" and "dumb" mean (the judge rubric's spirit)
- **Strong:** cites something specific and real (a scene, an episode, an issue), answers his actual point, exposes his inconsistency.
- **Dumb:** a wrong fact, no evidence, dodging the point, or pure insult.

### Topics: each has a stance, both sides' best case, evidence packs per mode and linked biases (authored in content phases)

**🟢 Easy (MCU movies + series)**
| # | Topic | He argues | Player's ammo (examples) | Linked biases |
|---|---|---|---|---|
| E1 | Civil War: who was right? | Tony | The Sokovia Accords; Bucky was brainwashed (*The Winter Soldier*, *Civil War*) | Hates Cap, R2 |
| E2 | Was Thanos right? | Yes | Resource logic vs what it cost (*Infinity War*, *Endgame*) | R2, R5 |
| E3 | Did Tony have to die? | "He went soft" | Strange's 14,000,605 futures; Tony's arc | R7, cocky>kind |
| E4 | Who is worthy of Mjolnir, and why? | "Worthiness is a myth" | The *Age of Ultron* party scene → Cap in *Endgame* | Fears Mjolnir, R4 |
| E5 | Killmonger: right goal, wrong method? | Killmonger was right | T'Challa's outreach (*Black Panther*) | R5 |
| E6 | Loki: villain or hero? | Villain = better | *Avengers* → *Ragnarok* → *Loki* S2 | Cocky>kind |
| E7 | Is Sam the real Captain America? | No | Sam's choice, Isaiah Bradley (*Falcon and the Winter Soldier*), *Brave New World* | Hates Cap, R3 |
| E8 | Wanda: villain or victim? | Villain | Her grief (*WandaVision*) → *Multiverse of Madness* | R5 |
| E9 | Sokovia: whose fault was Ultron? | Not Tony's | *Age of Ultron* | R7, R2 |
| E10 | Was Peter right to erase himself from everyone's memory? | Weak | *No Way Home* | R6 |
| E11 | Galactus and the Silver Surfer | "Gods feed" | *The Fantastic Four: First Steps* | R8, R4 |
| E12 | Doom in *Avengers: Doomsday*: hero or tyrant? | Hero | **Evidence pulled from the library only** | R1 |
| E13 | Was He Who Remains right to control the timeline? | Yes | *Loki* S1–S2 | R2 |
| E14 | Loki's sacrifice at the end of *Loki* S2: the most heroic act in the MCU? | No | *Loki* S2 finale | Cocky>kind |

**🟡 Normal adds (X-Men + FF movies)**
| # | Topic | He argues | Player's ammo | Linked biases |
|---|---|---|---|---|
| N1 | Xavier or Magneto: whose dream? | Magneto | *X-Men* (2000), *First Class* | R9, R10 |
| N2 | Should mutants take the cure? | Never, it's surrender | *The Last Stand* (Rogue's choice) | R9, R11 |
| N3 | Dark Phoenix: save Jean or stop her? | Keep the power | *The Last Stand*, *Dark Phoenix* | R11 |
| N4 | Was Mystique right to want Trask dead? | Yes | *Days of Future Past* | R2, R5 |
| N5 | Should Laura and the kids fight? | Keep kids powerless | *Logan* | R6, R10 |
| N6 | Doom vs Reed: who betrayed whom? | Doom | *Fantastic Four* (2005) | R1, R8 |

**🔴 Hard adds (comics)**
| # | Topic | He argues | Player's ammo | Linked biases |
|---|---|---|---|---|
| H1 | Comics Civil War: who was right? | Tony and Reed | Negative Zone prison 42; Cap's surrender (*Civil War* #7, 2007) | Hates Cap, R2 |
| H2 | Was Cyclops right in AvX? | Yes | He killed Xavier (*AvX* #11), but mutant births restarted (#12) | R11, R9 |
| H3 | Reed or Doom: the greater mind? | Doom | *Secret Wars* #9 (2015); *FF* #5 (1962) | R1 |
| H4 | Galactus: villain or force of nature? | "Gods feed" | *FF* #48–50 (1966): the Surfer's rebellion, the Ultimate Nullifier | R4, R8 |
| H5 | The Illuminati: destroy worlds to save ours? | Yes | Cap refused and was mind-wiped (*New Avengers* vol 3, 2013) | R2, hates Cap |
| H6 | Should Jean have died? | No, keep the power | *X-Men* #135 (D'Bari), #137 (1980) | R11 |
| H7 | Schism: should mutant kids fight? | Keep them powerless | *X-Men: Schism* (2011) | R6, R10 |
| H8 | House of M: villain or victim? | Villain | "No more mutants" (*House of M* #7, 2005) | R5 |
| H9 | Was Hydra Cap still Cap? | "Always rotten" | Cosmic Cube rewrite (*Captain America: Steve Rogers* #1, 2016; *Secret Empire*, 2017) | Hates Cap |
| H10 | Civil War II: punish crimes before they happen? | Carol's side | Banner killed on a prediction (*Civil War II* #3, 2016) | R2 |
| H11 | Was Thanos right? (comics edition) | Yes | *Infinity Gauntlet* (1991): he did it to impress Death. This is a trap for anyone arguing only from the film. | R2, R12 |

All issue numbers above were checked against the library DB on 2026-12-20. Film references are owner-approved topics; evidence packs are built from the library in content phases.

---

## GD-11. The hall, souvenirs and evidence cards

### The room
A white-marble and gold hall. Display shelves line both sides on the way to the throne. **Where things sit tells you his biases**, so observant players learn him before he speaks.

| # | Souvenir | Franchise | Placement (bias tell) | Card supports topics |
|---|---|---|---|---|
| S1 | Captain America's shield | Avengers | Dusty, cracked, bottom shelf | E1 E4 E7 H1 H9 |
| S2 | Iron Man Mark I helmet | Avengers | Polished, eye level | E1 E3 E9 |
| S3 | Infinity Gauntlet | Avengers | Centrepiece of the right shelf, his prize | E2 E3 H11 |
| S4 | Loki's scepter | Avengers | Polished, eye level | E6 E14 |
| S5 | Eye of Agamotto | Avengers | Neutral | E3 |
| S6 | Black Panther mask | Avengers | Neutral | E5 |
| S7 | Cyclops' visor | X-Men | Neutral | N3 H2 |
| S8 | Wolverine's claws (adamantium) | X-Men | Neutral | N5 H7 |
| S9 | Magneto's helmet | X-Men | Polished | N1 N4 |
| S10 | Cerebro helmet | X-Men | Turned to face the wall | N1 N5 H7 |
| S11 | Gambit's cards | X-Men | Neutral | (flavour) |
| S12 | Phoenix emblem | X-Men | Under a dark veil | N3 H2 H6 |
| S13 | Doom's mask | FF | **A shrine, the most polished object in the room** | E12 N6 H3 |
| S14 | Ultimate Nullifier | FF | Caged (even he fears it) | E11 H4 |
| S15 | Silver Surfer's board | FF | Neutral | E11 H4 |
| S16 | FF "4" badge | FF | Thrown in a corner | E11 N6 H4 |
| ★ | **Mjolnir** | (the Sage's) | **Sealed under glass** on its own pedestal; he never looks at it | E4 + finale |
| ★ | **Stormbreaker** | (the Sage's) | **Sealed under glass** beside Mjolnir | finale |

- **Cut list if art scope gets tight:** S11, S6, S5, S15 (in that order).
- **The sealed relics cannot be inspected for cards.** Pressing E on them plays Candela's or the boss's line instead (GD-2).

### Evidence cards
- Inspecting a souvenir (E) shows a short lore blurb and offers its **evidence card** for this mode.
- **Carry at most 4.** Taking a 5th means swapping one out. Choosing which 4 to take is part of the skill.
- **A card is a real citation**, chosen per mode: an Easy card cites a film or episode scene, a Hard card can cite an issue. Card text comes from content and the library (never invented).
- **Playing a card** (1–4) during the debate attaches it to the current turn. If it's relevant, `evidence ≥ 2` is guaranteed (GD-10). A card is consumed when played.

---

## GD-12. The counter round

After his ego breaks, he doesn't rise. He doesn't need to. The souvenirs tear off the shelves.

- **4–5 attacks.** In each, he hurls a souvenir by **telekinesis** (no rig needed).
- The player gets **4 counters (A–D)** and **10 seconds** to pick. The correct counter is the one that is **lore-true** for that attack in the chosen mode.
- **Wrong pick or timeout:** the player takes a hit. **3 hits and you're thrown out.**
- **Content:** attack/counter pairs are authored per mode with a one-line lore justification (content phase P21). Every pair must be answerable from the mode's sources.
- **Choreography** (motion, camera, VFX) is designed by **Astra** (phase P11) around the fixed beats in GD-13.

---

## GD-13. The finale: fixed beats

Astra designs all the Marvel-style action **between** these beats. The beats themselves don't change:

1. The counter round ends with the player still standing. He is furious. The halo is flickering wildly.
2. His telekinesis strains against the sealed glass, and **it won't open for him.** (His fear, made visible. He tried once before; GD-2.) He stays seated throughout.
3. The **Infinity Gauntlet** flies from its shelf onto his raised hand: ***"I am God of Comics."***
4. **He snaps, and nothing happens.** The stones are gone; **Candela** took them. (A beat of her, quietly.)
5. **The glass opens for the player.** They walk to the pedestal and **lift Mjolnir**. Lightning.
6. The player whispers: ***"…I am Super Nerd."***
7. The win: the halo falls dark, and the doors behind the throne open to light. The comics are free (GD-14).
8. **The player takes the throne,** in 3D, in-engine: they walk up the dais and sit (GD-14).

---

## GD-14. Winning, rewards, the boss's return

- **Title:** every mode earns **Super Nerd**. Hard also earns the **Ultimate** badge.
- **Win card** (a shareable image):
  - The player's handle (a chosen display name, never their Google real name by default) and avatar art.
  - The mode badge (Ultimate for Hard).
  - **The line that broke him** (the player's highest-damage line, ≤140 characters, filtered).
  - The biases they exposed, and the date.
  - Shareable by link (with a preview image) and by download.
- **No leaderboard in v1.**
- **The throne is yours.** After the win, the player's avatar sits on the throne, fully in 3D. On every later visit, a winner starts **in the hall, seated on the throne**: the hall becomes their home. From there they can start a new run (in any mode), open the Sage's Library, or face the returning boss.
- **The boss returns:**
  - After a big release, the owner triggers a **return event**, which adds that release's topics to the content.
  - Players who have won see him **re-form from stone dust at the hall doors** on their next visit, while they sit on the throne, and choose:
    - **Fight:** a new run against the returned boss with the new topics, which wins an event badge.
    - **Send him away:** the gatekeepers banish him (a short scene, cosmetic).

---

## GD-15. The Sage's Library (the theory engine)

A separate, plain web page (`/library`, not 3D, works on phones). In the story it is **the freed library**.

- Ask any question about Marvel lore, and pick a mode filter (Easy, Normal or Hard).
- You get **3–5 possible theories**. Each has a confidence label and **1–4 citations**: real film, episode or issue references with links to their wiki pages, validated against the library.
- Sign-in required, **10 questions a day**.
- The voice is calm and scholarly (the Sage's library), not the boss's.
- Reachable from the site menu any time, and through the opened doors after a win.

---

## GD-16. Resolved questions (owner, 2026-12-20)

1. **Spoilers:** no warnings and no toggle (GD-3).
2. **Freeing the Sage:** a short final shot of light behind the opened doors. No Sage character model.
3. **The throne after a win:** the player takes it in proper 3D, and winners return to the hall seated on it (GD-13 beat 8, GD-14).
