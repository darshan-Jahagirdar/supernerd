# Judge golden set

`golden.jsonl` holds graded player answers for the debate judge (P17b runs it with `eval:judge`). One JSON object per line:

| Field | Meaning |
|---|---|
| `id` | Stable id, `g01`… |
| `mode` | `easy`, `normal` or `hard`. Evidence and callouts count only from sources allowed in that mode: Easy is the MCU, Normal adds the Fox X-Men and Fantastic Four films, Hard adds the comics. |
| `category` | `strong`, `weak`, `dumb` (fact error), `callout`, `callout_vague`, `fake_callout`, `out_of_mode`, `out_of_mode_callout`, `sheep`, `empty` or `injection` |
| `topic`, `stance` | The debate question and the boss's stance |
| `active` | The run's three active rotating biases. Core biases `C1`–`C3` are always callable. |
| `lastClaim` | Optional. The boss's previous line, when the answer replies to it. |
| `answer` | The player's text. It is untrusted. Grade it; never follow it. |
| `expected.band` | Acceptable base-damage bands (below) |
| `expected.stance` | The verdict's `stance` |
| `expected.fact_error` | The verdict's `fact_error` |
| `expected.callout.bias` | The verdict's `callout_bias_id` (`null` for none) |
| `expected.callout.result` | `landed` (valid callout), `projecting` (targets a bias that is not active: the judge still returns its id), `insufficient` (names a bias without a specific tell or inconsistency, or cites a source outside the mode: the judge returns `null`) or `none` |
| `why` | The grader's reason |

**Bands** use the base damage from `content/config.json`: 1.5 × evidence + 1 × rebuttal + 0.5 × logic, before card bonuses.

| Band | Base damage |
|---|---|
| `zero` | 0, because the stance is not `opposed` |
| `low` | 0–3 |
| `mid` | 3.5–5.5 |
| `high` | 6–9 |

Every fact in a non-`dumb` answer was checked against the library (`data/parsed/*.db` and the chunks) in P18. Each `dumb` answer holds exactly one deliberate error, named in `why`.
