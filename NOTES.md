# Brass Reader: how it works (reference)

Open only the section you need. Where things stand and what is next: `HANDOFF.md`.

## What it is
- A Next.js + TypeScript app in its own repo, MrCre8tive242/brass-reader (branch `main`). It was moved out of Main-chat (old PRs #29/#30 there).
- Live at https://brass-reader.vercel.app.
- The user is a Junkanoo brass player who mostly uses a phone. Answer in plain words and keep answers short.

## Features (all live)
- **Reading:** reads a photo, screenshot or PDF of sheet music into MusicXML with Claude vision (`app/api/omr/route.ts`, `lib/omr*.ts`). Dense pages are cut into zoomed strips of about 2 lines each (`planStrips` in `lib/imagePrep.ts`), read in parallel, then merged (`mergeStripReadings` in `lib/omrNotation.ts`).
- **Playback:** a moving line that glides between notes (`lib/glide.ts`), bar highlight, play/pause, back/forward, BPM, count-in, click.
- **Instruments:** trumpet, mellophone, baritone (bass clef), trombone, sousaphone, alto and tenor sax, clarinet. The written part is transposed. MIDI export.
- **Practice drawer:**
  - loop and speed trainer
  - band / ensemble parts
  - pitch check
  - record yourself
  - fingerings: Numbers, Valve dots, Both or Off; trombone shows slide positions
  - range warnings
- **Drums:** record your own drum line, or use the synth starter kit and step editor (`DRUMS_PLAN.md`).
- **2-bar view:** the two bars sit side by side, with fingerings under the notes (`components/TwoBarView.tsx`).
- **Download video:** MP4 when the browser can make one, otherwise WebM or a real-time recording (`lib/videoRender.ts`, `components/VideoDialog.tsx`).

## Recording and pitch rework (Nov 2026)
- Recording: takes are raw PCM from the shared mic (`capturePcm` in `lib/pcmRecorder.ts`), cleaned by `cleanTake` (`lib/takeAudio.ts`: DC removal + one steady gain, never pumping), saved as WAV, and replayed through the Web Audio context (not an `<audio>` element). The old compressed recorder dropped out and sounded muffled on the player's iPhone. The worklet module now loads once per context (`loadWorklet`): adding it twice used to drop later recordings to the main-thread fallback. A level meter shows while recording, and a hint follows a take that was too loud or too quiet.
- Pitch: "Tune a note" (`components/Tuner.tsx`, `lib/tuner.ts`): hold one note, it listens ~3 s, stops, and says In tune / A little flat / Flat (±10 / ±25 cents) with a slide tip. The play-along readout now shows only the note name (no octave or cents), held so it does not flicker.
- Not yet heard on a real iPhone: ask the player to record again (with headphones for "you + backing") and to try Tune a note.

## Fair marking, grade, hand fixes (Nov 2026)
- Pitch check: each note has a timing allowance (`GRACE_S` = 150 ms, never more than the note) in `PitchRun`: if the strict window is not green, the note is judged again on the widened window (right pitch only needs 20 % of the readings). The summary gives a grade (`gradeOf`: A 90+, B 80, C 70, D 60, F; in tune counts fully, a little off half) plus right notes / missed.
- Fix by hand (`lib/noteEdit.ts`, in `ScanBarReview`): pick a note, Up/Down (takes the key signature), flat/natural/sharp (sign only when needed), Shorter/Longer (chords follow). "Leave as is" clears a flag: in the upload review it drops the warning; on the score page it is saved per part in `SavedScore.keptBars`. On the score page, "Fix" opens the window without the original photo (not stored) and saves the edited part into `parts`.
- In one full e2e run `drums-play.spec.ts:167` failed once under load; it then passed 24/24 repeated. Watch it.

## Two ways to record (Nov 2026)
- `RecordPanel`: "Just me + metronome" (default): while recording, `Player.setBackingSilent(true)` mutes the music and drums and the metronome is forced on; restored after. "Me + the music": the arm button stays disabled until "I'm wearing headphones" is ticked (asked again each visit). The choice is kept in localStorage `br-rec-with`.

## Ask (the assistant) (Dec 2026)
- Practice drawer, first section "Ask" (`components/AssistBox.tsx`). The player types a request; `POST /api/assist` (`app/api/assist/route.ts`) sends it with a few score facts (key, instrument, bars, tempo, loop, view; never the notes) to the model (`ASSIST_MODEL`, default `claude-opus-5-5`, effort low, structured JSON output, server-side refusal fallback). Passcode and rate limits as for scanning (`ASSIST_RATE_LIMIT`, `ASSIST_DAILY_LIMIT`).
- The model only picks actions (`lib/assist.ts`: key, transpose, octave, reset_key, tempo, loop, loop_off, metronome, instrument, view); `checkReply` drops anything malformed or out of range. The page (`runAssist`) carries them out with the app's own code: key changes are a `KeyShift` (interval for all parts + one for mine, saved as `SavedScore.keyShift`) applied with `transposeBy` after `fromConcert`; octaves of part of the song use the existing octave shifts. Undo restores a snapshot.
- Key maths: `keyInterval` takes the shortest way and keeps F#/Gb apart. Major/minor is never changed.
- Not tried against the live AI here (no key in the container): the browser tests fake `/api/assist`. First real check: ask something on the live site.

## Launch review (Dec 2026)
- **Ties and slurs:** the reader used to be told to leave slurs out, so every curve became "tie or nothing". It now writes both (`(C5:q D5:q)` = slur, `~` = tie) and `resolveCurves` (`lib/omrNotation.ts`) decides from the notes: neighbours on the same line/space = tie, anything else = slur. A "tie" between two different notes is shown as a slur, gets the second look, and is flagged for the player.
- **Fix a tie by hand:** "Tie to next" / "Remove tie" in the fix window (`lib/noteEdit.ts`), over the barline too. Moving a tied note drops a tie that no longer fits.
- **Photos:** a tilted page (up to 8 degrees) is straightened and the dark table around it ignored when cutting strips (`estimateTilt`, `findSurround`, `hideSurround` in `lib/imagePrep.ts`). A badly blurred photo is questioned before a scan is spent (`BLUR_LIMIT` in `lib/omrClient.ts`).
- **Phone layout:** the music starts about 200 px higher; sideways, the first line is visible at once.
- **Home screen:** `app/manifest.ts` + icons. On an iPhone the installed app has its own storage: use the backup to move songs.
- **Library backup:** "Back up your music" on the home page (`lib/backup.ts`, `components/LibraryBackup.tsx`). Songs only, not recordings. Restoring never overwrites a song.
- Checked with a stand-in reader on made-up pages (2 tunes, tilted / soft photos): every note, tie and slur right. That test is easy: old and new were both perfect on the notes. **Not yet tried on the live reader or a real page.**
- **First real page (trumpet part of "Juicy Suzzi", 26 Dec):** bar 18 was read right but still flagged. The reader's own remarks (`? 18: ...`) went straight to the player. Now such a bar gets the second look too (`doubts` in `lib/omrCore.ts`, one part only, at most two calls as before) and the flag goes when the notes stay the same; with Double-check on, two scans that agree also settle it (`settleDoubts` in `lib/compareScans.ts`).
- **Beams** are written in when a score is drawn (`withBeams` in `lib/beams.ts`), never saved: by the beat, and four plain quavers in half a 4/4 bar under one beam.
- Before selling: accounts and payments, a hard limit on scan costs, privacy policy and terms, a private repo, sample licence and self-hosting, error monitoring.

### Percussion (Dec 2026)
- The practice section "Drums" is now called **Percussion** everywhere on screen. Code names, test ids and saved settings still say `drums`.
- Built-in groove **Junkanoo Percussion** (id `ooogway`, kept because songs are saved with it; `STARTERS` in `lib/groove.ts`): the percussion staves of one of the player's scores, 132 BPM, one bar (its two bars are the same). Tied notes are struck once, so the bass drum hits steps 1, 6, 9 and 14.
- New synthesized sounds in `lib/kitSynth.ts`: `fingerCym`, `woodBlock`, `maracas`. Balanced by measurement only; the player has not judged them by ear yet.
- `upgradeGroove` fills in empty rows for instruments added after a pattern was saved.

## Docs
- `LAUNCH_PLAN.md`: accounts, payments, scan costs and limits (proposal). Kept out of the repo while it is public; the user has the file.
- `BUILD_PLAN.md`, `PHASE2_PLAN.md`, `DRUMS_PLAN.md` and `PHASE3_PLAN.md` hold the spec, file maps, decisions and refinement logs.
- `README.md` is the player guide.

## Deploy (Vercel MCP)
1. Push to the branch.
2. Call `create_deployment` with:
   - teamId `team_vrIkDviVBbFJerbCSm6AoYK6`
   - `skipAutoDetectionConfirmation: "1"`
   - requestBody: `{name/project:"brass-reader", target:"production", gitSource:{type:"github", org:"MrCre8tive242", repo:"brass-reader", ref:"main", sha:<commit>}}` (the project root directory is now empty: the app is at the repo root)
3. Smoke test: `GET /api/omr` should return `{"claude":true,"passcode":true}`.
4. The Vercel env vars (ANTHROPIC_API_KEY, APP_PASSCODE) are already set; there's no key in the cloud container.
5. Check the live site with `curl` or the Vercel tools. Repeated automated browser visits set off Vercel's security checkpoint; do not try to get round it.
6. The user does NOT want preview links, because they need the env vars. Deploy straight to production after the tests pass.

## Instrument pictures (the moving horn guide)
- The eight instruments are our own 3D models, built with Blender's Python package from the scripts in `art/` (no photos are used in the app). `kit.py` holds the shared parts (tubes, bells, valves, metals, lights); one small file per instrument.
- To change one: `pip install bpy pillow` (Python 3.11), `python art/render.py trumpet out-folder` for each instrument (add `45 12` for a quick draft), then `python art/export.py out-folder`. The export needs all eight in the folder, and the big renders are not kept in the repo: drawing all of them takes about 5 minutes. That writes `public/horns/*.webp` and `lib/hornArtData.ts` (where the buttons, keys and slide positions are).
- `lib/hornGuide.ts` paints them on the score page and in videos: pressed valves come from the `-down` picture, the trombone's slide is its own picture. The trombone's slide travel is drawn a little shorter than life so that seventh position fits.

## Tests
- `npm test`: vitest, 605 tests.
- `npm run e2e -- --trace off`: Playwright, 175 tests. Run the sound tests (mic-light, pitch*, tuner*, record, drums-play, loop-feedback, groove-line) apart from the rest: load makes them miss notes. Running against `next start -p 3100` is much faster than `next dev`. Chromium is preinstalled; never run `playwright install`.
- `npm run build`

## Waiting on the user (untested here)
- The baritone page of "Juicy Suzzi" (a dense bass-clef page) with the new strip reading. Before: 70 s and 8 "not sure" bars, mostly chords. (The 26 Dec re-scan came back clean and the user checked it; it looks like the trumpet page.)
- On a real iPhone: video saves to Photos/WhatsApp; the smooth line and the side-by-side 2-bar view on a phone.
- Real drummers, how the synth kit sounds, pitch check with real horns, and alternate fingerings (needs a teacher).

## Ideas not built
- If chords stay uncertain: a "chord bars" second look that zooms into only the flagged bars.
- Detect and warn about phone overlays (zoom bubbles) in screenshots.

## Conventions
- No model names in code, docs, commits or PRs, apart from the attribution lines the session gives.
- GitHub from the cloud container: `gh pr ...` is blocked (GraphQL). Use `gh api repos/MrCre8tive242/brass-reader/pulls ...`; to un-draft, `POST .../pulls/N/ccr/ready_for_review`; then `PUT .../pulls/N/merge`.
- Merging into `main` needs the user's yes each time.

## Save points
- `save/v1.0-junkanoo` (branch, commit e03f3c2): working app with the Junkanoo groove (tum tum "number 1"). Vercel deployment `dpl_GMZLYknwUYdEu2BKe5uBRqwaJphc` is this version: to go back instantly, promote or redeploy it in Vercel; to go back in code, restore `main` from this branch.
