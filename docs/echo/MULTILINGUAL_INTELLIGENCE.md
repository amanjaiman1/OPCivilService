# Project Echo — Multilingual Intelligence

Echo reads English, romanised Hindi (Hinglish) and Devanagari, mixed in
one sentence. Phase 02 added what speech needed on top of Phase 01.

## From the recogniser's text to Echo's words

- **Devanagari** words Echo knows are mapped through its lexicon; others
  are transliterated (`language/transliterate.ts`) and matched to a
  lexicon word by a loose key that ignores aspiration and vowel length, so
  a recogniser's "गंता" is "ghanta". Only unique matches count, and only
  against Echo's own lexicon, never against a person's records.
- **Script limit** in the recogniser: Latin and Devanagari only, so Hindi
  is never written in Urdu script, which Echo couldn't read.
- **Spoken repairs** (`session/corrections.ts`): "actually make it three
  and a half", "teen ghante nahi, dhaai ghante", "fifty nahi, fifteen",
  "scratch that", in one breath or as the next recording. Two possible
  targets ask which; "also" makes it an addition, not a repair.

## Rules added in Phase 02

- Hindi tense from grammar (`language/tense.ts`): ergative *maine*,
  perfective verbs (*lagayi*, *padhi*), clause-final light verbs.
- Particles and two-letter words never identify a record alone.
- "up by" adds, "to" sets; "aur" after an amount adds ("ek litre aur").
- Coordinated objects of different kinds split into one clause each
  ("Completed Federalism and my weekly Polity objective").
- Decimals in words ("ek point paanch"), "a quarter of an hour".
- Dates: "a week ago", "fortnight"; an unread "ago" never falls back to
  today.
- A date cut off by a comma ("Yesterday, I studied…") belongs to the next
  clause; a bare number is a goal's progress only when the goal is named
  best.

## The brief's examples (text pipeline, tested)

| Said | Proposed |
|---|---|
| Aaj maine Polity teen ghante padhi aur Fundamental Rights complete kiya. | 180 min Polity today; Fundamental Rights completed |
| Kal dedh ghanta Economy revise ki aur chaar kilometre running ki. | 90 min Economy yesterday (as study time, flagged); 4 km asks add-or-set (a run is recorded) |
| History mein do ghante aur add kar do. | Modern History +120 → 210 |
| (after "…teen ghante padhi") Actually teen ghante nahi, dhaai ghante. | the draft becomes "…dhaai ghante padhi" |
| Maine paani do litre piya aur ek ghanta meditation ki. | water asks add-or-set (1 L recorded); 60 min meditation |
| Today I revised Article thirty-two and studied Laxmikanth for forty-five minutes. | 45 min Polity (Laxmikanth's subject); Article 32 asks which revision item |
| Dedh ghanta Polity. / Dhaai ghante History. | 90 min Polity; History asks add-or-set (time recorded) |
| Three hours and forty-five minutes of Geography. | 225 min |
| Ek point paanch litre paani piya. | 1.5 L, asks add-or-set |
| Maine kal Economy revise ki. | asks which Economy item |
| Completed Fundamental Rights and my weekly Polity objective. | both completed |

By voice the same sentences depend on the recogniser: see
[AUDIO_BENCHMARKS.md](AUDIO_BENCHMARKS.md). English works; Hindi and
Hinglish speech mostly don't yet.
