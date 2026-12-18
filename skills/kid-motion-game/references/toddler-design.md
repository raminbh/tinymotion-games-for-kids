# Designing for small children

The kit is made for a 2.5-year-old first. These rules come from that target and from the three
games already built. Apply the rules of the child's age band, and all the general rules.

## General rules (every age)

1. **Whole-body play.** The child moves in front of a TV. Use touches with big arm moves, walking,
   jumping, freezing, hands up. Not fine finger moves.
2. **No fail state.** Nothing is "wrong". A miss gives a small sparkle or nothing. Nothing breaks,
   crashes, dies, explodes, or gets lost. Danger is shown as "everybody stops", never as harm.
3. **The parent's voice for every instruction**, with a picture or a motion at the same time.
   No text for the child. Short words the child knows: "red", "stop!", "go!", "where is it?", "well done!".
4. **Fast, rich reward** within 0.3 s of every success: a sound, an animation, confetti, the voice,
   and a star. Five stars = the kit's big celebration.
5. **Invite, do not wait.** After about 9 s without a success: the target wiggles, a soft blip, and
   the voice asks ("ball where?"). Repeat every 9 s, never faster.
6. **The parent can always help.** A tap or click on the target does the same as the child's move.
   Also give the parent a way to move a stuck game on (for example, a tap skips a waiting phase).
7. **Calm pace.** One thing changes at a time. Slow moves (a toy crosses the screen in 2–4 s).
   No flashing faster than 3 times per second. No sudden loud sounds (keep `brake`, `horn` soft).
8. **Safe space.** The child walks and jumps in a room. Keep targets reachable from where he stands;
   a walking game needs about 3 m of clear floor, and the parent should be told so in HOW_TO_PLAY.md.
9. **Privacy.** The camera picture stays on the device. No network calls, no recording of video,
   no names or photos stored by the game.
10. **Short sessions.** The kit ends the session after the parent's time limit (default 10 min)
    with a calm "bye" screen. Use `canEnd()` so it does not end in the middle of an action.
11. **Seen as a mirror.** The child must see himself. Overlays are partly transparent; keep the
    middle of the screen, where his body is, mostly free.
12. **Repeatable.** The same small loop is fun many times. Variety comes from colors, positions,
    and small surprises (a duck crosses, a car honks "thank you"), not from new rules.

## Age bands

| | 2–3 years (default) | 3–4 years | 4–6 years |
|---|---|---|---|
| Touch zone radius | ≥ 12% of screen height | ≥ 10% | ≥ 8% |
| Targets on screen at once | 1 (at most 2) | 2–3 | 3–5 |
| Choices (for example colors to pick from) | 1–2 | 2–3 | 3–4 |
| Speed of moving targets | crosses the screen in ≥ 3 s | ≥ 2 s | ≥ 1.2 s |
| Steps in one round | 1 (move → reward) | 2 (wait, then move) | 2–3 (sequence, count to 3) |
| Waiting time asked (freeze, "wait for green") | 2–3 s | 3–6 s | 5–10 s |
| Idle prompt after | 9 s | 9 s | 12 s |
| Words in one voice cue | 1–2 | 2–3 | 3–4 |
| Concepts | cause → effect, colors, stop/go, big/small | + matching, sorting by color, left/right by picture | + counting to 5, simple turn-taking, follow a sequence |
| Session | 5–10 min | 10 min | 10–15 min |

## Feedback checklist for one success

- Sound: `ding`, `boing`, `sparkle`, or a theme sound (`horn` for a car, `quack` for a duck).
- Motion: the object bounces, spins, or does its "happy" action (a car drives, a train leaves).
- Confetti: `kit.fx.burst(pos, { hex: objectColor })`.
- Voice: the object word and/or its color, or "bravo".
- `kit.reward.star()`.

## Things that look fine but fail with a toddler

- Small or close-together targets: the hand hits two zones, or none.
- Targets low on the screen: the child bends and leaves the camera picture. Put touch targets
  between 35% and 80% of the screen height (from the bottom).
- A rule that needs the child to stay still for a long time.
- Several voices or sounds at the same time: one voice cue at a time.
- A mirror that is not mirrored: the front camera must show the picture like a mirror (the kit does this).
- A fail-like animation (a fall, a sad face, a crash). Use stopping, waiting, and happy faces.
- Motion detection counted as a touch for a "stand still" rule: in motion-only mode a still child
  is invisible. Always give a tap fallback for it.
