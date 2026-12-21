# BackTrack

A quiet backing track for drum and singing practice: playback and visualizing of musical information.
Live at https://harmonicsystems.github.io/backtrack/. No build, no dependencies: serve the folder
(`python3 -m http.server 8766`) and open it. Notes for working on it are in `CLAUDE.md`.

Run the preset, Tap Clock and Voice study tests with `npm test`. They use Node’s built-in test runner and need no install.

## Tap Clock (`?tap`)

A keyboard practice screen for your internal clock, off unless the address has `?tap`
(https://harmonicsystems.github.io/backtrack/?tap). It then shows a **Tap Clock** button beside Setup in Groove.

- Tap the pad on the screen, or any key, four times to set the tempo; the click starts one beat after your fourth tap. Any key is a tap, so a
  foot switch that sends keystrokes works too. Esc stops; then one key answers "What slipped?"
  (**N** nothing, **T** tapping, **P** pitch, **V** vowel; any other key skips it).
- While it plays, the window is a road: beats come down it and land on the line above the hands as you hear them
  (when your taps move the beat, the ones ahead glide to their new places). Your taps leave small dots beside it.
  Below it is the hand guide (left hand A W E F, right hand J I O ;, thumbs on space), where the key you just tapped lights.
  The numbers sit in a strip at the bottom.
- **Taps per beat** (1, 2 or 4) sets the grid your taps fall on, for 8ths and 16ths. The four start taps are still
  beats. Steadiness is measured over a beat, so 16ths aren't read as less steady than quarters.
- The dial (responsiveness, 0 to 1) is how much the music follows you: at 0 it keeps its tempo, at 1 the next beat
  lands the average of your last two intervals after your last tap (two, so hands that land a few ms apart don't
  swing the music). Every 8 taps the app turns it up when your tapping is even and
  down, faster, when it isn't. **Pin** holds it where you set it.
- With Setup ▸ Groove ▸ Sound on **Machine**, the beat plays on that machine and follows the clock (the click
  only if Groove's click pattern is on). Drum loops can't follow a moving tempo, so with Drums it's the click.
- **Calibrate** plays 16 clicks after 4 to settle in on; the average distance of your taps from them becomes
  "on the beat". The screen and the keys each keep their own. Calibrate again when you change keyboard, speakers or headphones.
- Write what you're practising in **Practising** before you start (eighths, pinkies…); it goes in the log with
  every Pin/Auto change you make mid-session. What slipped? closes only on N, T, P, V or Esc, so a stray key can't skip it.
- The session log stays in this browser (the last 50 sessions): **Copy last** (the newest session), **Copy all** or
  **Export** (a JSON file). Each tap is logged with the key that made it and its distance from the heard beat in ms.
- The numbers to tune are constants at the top of `js/tapclock.js`. Tests: `node --test tools/test-tapclock.mjs`.

**Bluetooth adds delay and jitter.** Bluetooth speakers and headphones delay the sound by 100–300 ms, and the
browser's report of that delay is often wrong; Bluetooth keyboards add their own few to tens of milliseconds, unevenly.
Calibration removes the average delay but not the unevenness. For the steadiest readings use a wired keyboard and
wired headphones or the computer's own speakers.
