# HANDOFF: Brass Reader  (26 December 2026)

## Goal
Get Brass Reader (https://brass-reader.vercel.app) ready to sell in the new year: very polished, easy to use, premium but affordable. The user is a Junkanoo brass player, mostly on a phone: plain words, short answers.

## Done so far (all live and in `main`)
- Full launch review: ties and slurs are told apart, tilted and blurry photos handled, better phone layout, library backup.
- "Drums" is now "Percussion", with a new built-in beat, **Junkanoo Percussion**.
- All eight instruments rebuilt as real 3D pictures (Blender), with moving valves, slide and keys, on the score page and in videos.
- First real page checked ("Juicy Suzzi", trumpet): bar 18 was read right but wrongly flagged. Fixed: the reader checks its own doubts, and beams are grouped as printed.
- Last check: 605 unit and 175 browser tests pass.

## Decisions made (don't revisit)
- The beat is called **Junkanoo Percussion**, never the score's name.
- No preview links: deploy straight to production once the tests pass.
- No photos inside the app: instrument pictures are our own models. Real photos are only looked at for shape.
- The trombone slide is drawn a little shorter than life so that 7th position fits.

## Current state
- Repo `MrCre8tive242/Brass-Reader`. No feature work is open.
- `NOTES.md` has the details: deploy steps, tests, how each part works, how to redraw an instrument. Read only the section you need.
- Instruments: `art/*.py`, `lib/hornGuide.ts`, `lib/hornArtData.ts`, `public/horns/`.
- Built without a full photo to follow: trumpet, trombone, clarinet. Sax and clarinet keys are simplified.
- **Not proven yet:** the live reader on a whole real page (only bar 18 was seen), and the new check of its own doubts.

## Waiting on the user
- Scan "Juicy Suzzi" again with **Double-check notes** on, and say which bars are still flagged or wrong.
- Look at each new instrument; a side photo of their own horn would help.
- Listen to Junkanoo Percussion on their phone. Should the bass drum strike both tied notes? (Now it strikes once.)
- Ask "Sama" (the name on the score) for permission to use that beat before selling.

## Next steps
1. Ask for the "Juicy Suzzi" scan result and fix what it gets wrong. This is the biggest risk to selling.
2. Fix any instrument the user says looks wrong.
3. Plan accounts and payments, with a limit on scans per person (each scan costs money).
4. Privacy policy and terms, make the repo private, check the licence of the instrument sounds, add crash alerts.

## Model to use next
Sonnet for steps 1 and 2. Opus only to plan step 3, then back to Sonnet to build it.

## Start the new chat with
"Read HANDOFF.md and continue from Next steps 1."
