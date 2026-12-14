# CodeBeat

[Open CodeBeat](https://terminal.pald.me/codebeat/) and press **Play**. Tap a colored pad to remove a sound or an empty pad to add one. The first groove is ready to play.

![CodeBeat with the six tracks of Modern Funk](assets/studio.webp)

## Make a loop

1. Choose a groove or start with **Blank pattern**. Each group of four pads is one beat. On a phone, switch between steps 1–8 and 9–16 with the arrows.
2. For a simple dance beat, add kicks on 1, 5, 9 and 13. Add snares on 5 and 13 and hi-hats on 3, 7, 11 and 15.
3. Choose a pitch beside Synth or Bass before adding notes. Tap the track name to preview it, or use its speaker to mute it.
4. Try **Remix** for a variation. **Undo** restores the previous pattern, including after a clear or preset change.
5. **Save** replaces the one saved beat in this browser. Pick **My saved beat** under Groove to reload it. Copy your code elsewhere to keep additional versions.
6. **Export WAV** renders four passes of the longest track as 44.1 kHz stereo PCM, up to two minutes. Short tracks repeat independently. Random notes are chosen again during export.

## Code mode

Each token is one sixteenth note. A note duration changes how long it sounds, without adding steps. The editor keeps playing the last valid pattern while you correct errors.

```text
-- Eight steps per track
kick: 9---9---
snare: ----8---
hihat: *-5?3*-5-
synth: (C4|E4|G4)---D4:8---
bass: C2:4-------
```

- Drums use 1 through 9 for strength, * for a medium hit and o for an accent.
- A dash or dot is a rest. Spaces inside patterns are rests too.
- Notes accept sharps and flats. C4:8 is an eighth note. Default duration is a sixteenth.
- ? repeats the preceding step with 50% probability. ?3 gives 30%. Each visit rolls again.
- Use parentheses with a vertical bar to pick one note at random.

**Shortcuts** — Ctrl or Cmd with Enter toggles playback. Ctrl or Cmd with S saves. Arrow keys navigate the pads.

## Development

Run `python3 -m http.server 8000` from the repository root and open [localhost](http://localhost:8000). ES modules require HTTP. There is no build step or external runtime dependency.

Run `node tests/patterns.mjs` with Node 22.12+ to check timing, parsing, probability and edits. The audio engine uses Web Audio for both playback and offline rendering. Existing code saved under `codebeat_custom` is available under My saved beat.

See [LICENSE](LICENSE).
