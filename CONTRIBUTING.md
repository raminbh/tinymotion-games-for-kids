# Contributing to TinyMotion

Thank you for helping. TinyMotion is a small project for families, run by one parent in their spare time. Reviews can take a while.

## Before you start

- **Bug or idea?** Open an [issue](https://github.com/raminbh/tinymotion-games-for-kids/issues/new/choose) first. For a larger change, such as a new game, describe it in an issue and wait for a reply before you write code.
- **Security problem?** Do not open a public issue. Follow the [security policy](SECURITY.md).
- **Privacy:** never post children's names, photos, video, voice clips or pictures of your home in issues or pull requests.

## Rules every change must keep

- **Offline and private.** No network calls, CDNs, analytics, ads, remote speech or tracking. Camera frames and voice recordings never leave the device. All runtime files live in `web/`.
- **Toddler-safe design.** Whole-body moves, big touch zones, no fail state, no time pressure, no scary or loud sounds, a free middle of the screen in mirror games, and taps that always work. The [game-making skill](skills/kid-motion-game/SKILL.md) and the [game patterns](skills/kid-motion-game/references/game-patterns.md) explain the details.
- **Real-meal games** never reward eating speed.
- **No text in code.** Every visible word lives in `web/lang/<code>.js`, in every language file. See the [language skill](skills/kit-language/SKILL.md).
- **No build step.** Plain JavaScript modules only. No `package.json`, bundler or new dependency without an issue first.
- **Third-party files** need a compatible license and an entry in [web/vendor/README.md](web/vendor/README.md) with the version and source. Binary files (`.wasm`, `.task`, `.glb`, archives) need a verifiable source, or they will not be accepted.
- **No GitHub Actions or other automation** without an issue first.

## Make a pull request

1. Fork the repository and create a branch for one change.
2. Make the change. Keep it small and focused.
3. Run the checks with a recent Node.js version. Replace `traffic-light` with the game you changed:

   ```sh
   node tests/mapping.test.mjs
   node tests/filter.test.mjs
   node tests/lang.test.mjs
   node skills/kid-motion-game/scripts/check_game.mjs traffic-light
   ```

4. Start the changed game in a browser (`python serve.py 8000`, then open `http://localhost:8000`) and check the browser console for errors.
5. Open a pull request and fill in the template. Explain what you changed and how you tested it.

Pull requests are merged with **squash merge**, so your change becomes one commit on `main` with your name as the author.

## License

By contributing, you agree that your contribution is licensed under the [MIT license](LICENSE) of this project.
